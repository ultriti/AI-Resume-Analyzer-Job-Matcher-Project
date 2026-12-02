import json
import re
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS


class JobMatchPredictor:
    def __init__(self, artifact_dir: Path):
        self.artifact_dir = artifact_dir
        self.model = joblib.load(artifact_dir / "best_match_model.joblib")
        self.vectorizer = joblib.load(artifact_dir / "tfidf_vectorizer.joblib")
        self.svd = joblib.load(artifact_dir / "svd_model.joblib")
        self.scaler = joblib.load(artifact_dir / "feature_scaler.joblib")

        with (artifact_dir / "skills_vocab.json").open(encoding="utf-8") as file:
            skills_vocab = json.load(file)

        self.skill_patterns = {
            skill: re.compile(r"(?<!\w)" + re.escape(skill) + r"(?!\w)")
            for skill in skills_vocab
        }

        with (artifact_dir / "model_metadata.json").open(encoding="utf-8") as file:
            self.metadata = json.load(file)

    @staticmethod
    def clean_text(text: str) -> str:
        text = text.lower()
        text = re.sub(r"http\S+|www\S+", " ", text)
        text = re.sub(r"\S+@\S+", " ", text)
        text = re.sub(r"\+?\d[\d\s\-\(\)]{7,}\d", " ", text)
        text = re.sub(r"[^a-z0-9+#./\-\s]", " ", text)
        tokens = [token.strip("./-") for token in text.split()]
        tokens = [
            token
            for token in tokens
            if token and token not in ENGLISH_STOP_WORDS and len(token) > 1
        ]
        return " ".join(tokens)

    @staticmethod
    def extract_years_experience(text: str) -> float:
        matches = re.findall(r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b", text.lower())
        values = [float(match) for match in matches if float(match) <= 45.0]
        return max(values) if values else 0.0

    @staticmethod
    def extract_education_level(text: str) -> int:
        text = text.lower()
        if re.search(r"\b(ph\.?d|doctorate|doctoral)\b", text):
            return 4
        if re.search(r"\b(master|m\.s\.?|m\.sc|mba|m\.tech|m\.eng)\b", text):
            return 3
        if re.search(r"\b(bachelor|b\.s\.?|b\.sc|b\.tech|b\.e\.?|b\.a\.?)\b", text):
            return 2
        if re.search(r"\b(associate|diploma|high school)\b", text):
            return 1
        return 0

    def extract_skills(self, text: str) -> set[str]:
        text = text.lower()
        return {
            skill
            for skill, pattern in self.skill_patterns.items()
            if pattern.search(text)
        }

    @staticmethod
    def cosine_similarity(matrix_a, matrix_b) -> float:
        numerator = float(matrix_a.multiply(matrix_b).sum())
        norm_a = float(np.sqrt(matrix_a.multiply(matrix_a).sum()))
        norm_b = float(np.sqrt(matrix_b.multiply(matrix_b).sum()))
        return numerator / max(norm_a * norm_b, 1e-9)

    def build_features(self, resume_text: str, job_description: str) -> np.ndarray:
        clean_resume = self.clean_text(resume_text)
        clean_job = self.clean_text(job_description)

        resume_tfidf = self.vectorizer.transform([clean_resume])
        job_tfidf = self.vectorizer.transform([clean_job])
        tfidf_cosine = self.cosine_similarity(resume_tfidf, job_tfidf)

        resume_svd = self.svd.transform(resume_tfidf)
        job_svd = self.svd.transform(job_tfidf)
        svd_cosine = float(
            np.dot(resume_svd[0], job_svd[0])
            / max(np.linalg.norm(resume_svd[0]) * np.linalg.norm(job_svd[0]), 1e-9)
        )

        resume_tokens = set(clean_resume.split())
        job_tokens = set(clean_job.split())
        token_intersection = len(resume_tokens & job_tokens)
        token_union = max(len(resume_tokens | job_tokens), 1)
        resume_word_count = len(clean_resume.split())
        job_word_count = max(len(clean_job.split()), 1)
        resume_skills = self.extract_skills(resume_text)
        job_skills = self.extract_skills(job_description)
        matched_skills = resume_skills & job_skills

        resume_experience = self.extract_years_experience(resume_text)
        job_experience = self.extract_years_experience(job_description)
        resume_education = self.extract_education_level(resume_text)
        job_education = self.extract_education_level(job_description)

        tabular_features = np.asarray(
            [
                [
                    tfidf_cosine,
                    svd_cosine,
                    token_intersection / token_union,
                    token_intersection / max(len(job_tokens), 1),
                    resume_word_count,
                    job_word_count,
                    resume_word_count / job_word_count,
                    len(matched_skills),
                    len(resume_skills),
                    len(job_skills),
                    len(matched_skills) / max(len(job_skills), 1),
                    len(matched_skills) / max(len(resume_skills | job_skills), 1),
                    resume_experience,
                    job_experience,
                    resume_experience - job_experience,
                    min(resume_experience / max(job_experience, 1.0), 3.0)
                    if job_experience > 0
                    else 1.0,
                    resume_education,
                    job_education,
                    resume_education - job_education,
                    1.0 if resume_education >= job_education else 0.0,
                ]
            ],
            dtype=np.float32,
        )
        return np.hstack(
            [
                tabular_features,
                np.abs(resume_svd - job_svd),
                resume_svd * job_svd,
            ]
        )

    def predict(self, resume_text: str, job_description: str) -> dict[str, object]:
        features = self.build_features(resume_text, job_description)
        score = float(
            np.clip(self.model.predict(self.scaler.transform(features))[0], 0.0, 100.0)
        )
        resume_skills = self.extract_skills(resume_text)
        job_skills = self.extract_skills(job_description)

        if score >= 75.0:
            label = "Strong Match"
        elif score >= 60.0:
            label = "Good Match"
        elif score >= 40.0:
            label = "Moderate Match"
        else:
            label = "Low Match"

        return {
            "match_percentage": round(score, 2),
            "match_label": label,
            "matched_skills": sorted(resume_skills & job_skills),
            "missing_skills": sorted(job_skills - resume_skills),
            "model_name": self.metadata["best_model_name"],
        }


@lru_cache(maxsize=1)
def load_job_match_predictor(artifact_dir: str) -> JobMatchPredictor:
    return JobMatchPredictor(Path(artifact_dir))
