from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from pathlib import Path

import re
import pickle
from keras.models import load_model

from tensorflow.keras.preprocessing.sequence import pad_sequences
import numpy as np


from dependencies.Funtions import extract_information, multiple_job_analysis
from dependencies.job_match_prediction import load_job_match_predictor
from dependencies.pdf_funtionality import file_text_extraction
from pypdf.errors import PdfReadError
from schema.InputSchema import (
    HealthRepsonse,
    JobMatchPredictionResponse,
    PredictionResponse,
    ResumeAnalysisResponse,
    TextInput,
)


# ------------------------------------------
# load models and all other artifacts

BASE_DIR = Path(__file__).resolve().parent
ARTIFACTS_DIR = BASE_DIR / "Artifacts"
STATIC_DIR = BASE_DIR / "static"


# model path
model_pah = ARTIFACTS_DIR / "BiGRU_Model.keras"
# tokenizer path
tokenizer_pah = ARTIFACTS_DIR / "tokenizer.pkl"

# Mx Seq Len
max_seq_len = 50

labels = [
    "Business",
    "Cloud & Infrastructure",
    "Data & AI",
    "Design",
    "Marketing",
    "Product & Management",
    "Software Engineering",
]

# -------------------------------------
# main file server --------------------


# ------------------------
# load the model ---------

dl_model = {}  # { 1. BiGRU model 2. Tokenizer } -> true if both loaded , {} -> false


@asynccontextmanager
async def LifeSpan(app: FastAPI):
    print("Loading the model ....")
    dl_model["BiGRU"] = load_model(model_pah)

    with open(tokenizer_pah, "rb") as file:
        dl_model["Tokenizer"] = pickle.load(file)

    print("models are loaded successfully UL..")

    # to puase or stop the code or flow we use yeild

    yield  # model is paused but server is running and this point mdoel wait for request

    dl_model.clear()


app = FastAPI(lifespan=LifeSpan)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


def preprocessed_text(text: str) -> str:
    text = text.lower()
    text = re.sub(r"'", "", text)  # replace ' with empty str
    text = re.sub(r"[^a-z0-9\s]", " ", text)  # remove punct
    text = re.sub(r"\s+", " ", text).strip()  # remove extra spaces

    return text


# --------------------------------
# main forntend file
@app.get("/")
def server_ui():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(status_code=204)


@app.get("/.well-known/appspecific/com.chrome.devtools.json", include_in_schema=False)
def chrome_devtools_discovery():
    return Response(status_code=204)


# -----------------------------------
# health check up


@app.get("/health", response_model=HealthRepsonse)
def health_check():
    return HealthRepsonse(status="server is running UL !", model_loaded=bool(dl_model))


# ----------------------------------
# model predict


@app.post("/predict", response_model=PredictionResponse)
def prediction(text_input: TextInput):
    return predict_category(text_input.text)


def predict_category(input_text: str) -> PredictionResponse:
    BiGRU_model = dl_model.get("BiGRU")
    tokenizer = dl_model.get("Tokenizer")

    if BiGRU_model is None or tokenizer is None:
        raise HTTPException(
            status_code=503, detail="Model not loaded yet. Please load the model."
        )

    text = preprocessed_text(input_text)
    tokenized_text = tokenizer.texts_to_sequences([text])
    padded_text = pad_sequences(
        tokenized_text, maxlen=max_seq_len, padding="post", truncating="post"
    )
    probabilities = BiGRU_model.predict(padded_text)[0]
    predicted_index = int(np.argmax(probabilities))
    

    return PredictionResponse(
        text=input_text,
        prediction_emotion=labels[predicted_index],
        confidence=float(probabilities[predicted_index]),
        all_probabilities={
            label: float(probability)
            for label, probability in zip(labels, probabilities)
        },
    )


@app.post("/analyze-resume", response_model=ResumeAnalysisResponse)
def analyze_resume(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=415, detail="Upload a PDF resume.")

    profile = extract_information(file.file)
    if not profile["skills"]:
        raise HTTPException(
            status_code=422,
            detail="No supported skills were found in the uploaded resume.",
        )

    prediction_result = predict_category(profile["model_input"])
    job_analysis = multiple_job_analysis(profile["skills"])
    return ResumeAnalysisResponse(
        job_title=profile["job_title"],
        skills=profile["skills"],
        prediction_category=prediction_result.prediction_emotion,
        confidence=prediction_result.confidence,
        all_probabilities=prediction_result.all_probabilities,
        job_analysis=job_analysis,
    )


@app.post("/predict-job-match", response_model=JobMatchPredictionResponse)
def predict_job_match(
    file: UploadFile = File(...),
    job_description: str = Form(..., min_length=1, max_length=30000),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=415, detail="Upload a PDF resume.")

    try:
        resume_text = file_text_extraction(file.file).strip()
    except PdfReadError as error:
        raise HTTPException(status_code=422, detail="The uploaded PDF could not be read.") from error
    if not resume_text:
        raise HTTPException(
            status_code=422,
            detail="No readable text was found in the uploaded PDF resume.",
        )
    if not job_description.strip():
        raise HTTPException(status_code=422, detail="Enter a job description.")

    try:
        predictor = load_job_match_predictor(str(ARTIFACTS_DIR))
    except FileNotFoundError as error:
        raise HTTPException(
            status_code=503,
            detail="Job match model artifacts are missing from the backend Artifacts directory.",
        ) from error

    return predictor.predict(resume_text, job_description.strip())
