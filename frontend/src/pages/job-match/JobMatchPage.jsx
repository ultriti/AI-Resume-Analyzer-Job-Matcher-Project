import { useRef, useState } from "react";

export default function JobMatchPage() {
  const [file, setFile] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  function chooseFile(nextFile) {
    if (!nextFile) return;
    if (!nextFile.name.toLowerCase().endsWith(".pdf")) {
      setError("Please choose a PDF resume.");
      return;
    }
    setFile(nextFile);
    setError("");
    setResult(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!file) {
      setError("Upload your resume as a PDF to continue.");
      return;
    }
    if (!jobDescription.trim()) {
      setError("Add the job description you want to compare against.");
      return;
    }

    setError("");
    setResult(null);
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("job_description", jobDescription.trim());
      const response = await fetch("/predict-job-match", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Job match prediction failed.");
      if (typeof data.match_percentage !== "number" || !Array.isArray(data.matched_skills) || !Array.isArray(data.missing_skills)) {
        throw new Error("The server returned an invalid match result.");
      }
      setResult(data);
    } catch (requestError) {
      setError(requestError.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function clearResume() {
    setFile(null);
    setResult(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="animate-fade-in">
      <section className="relative overflow-hidden py-16 px-6">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[620px] h-[300px] bg-[var(--color-cyan)]/8 rounded-full blur-[120px] pointer-events-none" />
        <div className="relative max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[var(--color-cyan)]/20 bg-[var(--color-cyan)]/5 text-[var(--color-cyan)] text-xs font-bold uppercase tracking-wider mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-cyan)] dot-pulse" />
            Resume + Job Description
          </div>
          <h1 className="font-[var(--font-heading)] text-5xl md:text-6xl font-bold leading-[1.1] mb-5">
            Find your{" "}
            <em className="not-italic bg-gradient-to-r from-[var(--color-cyan)] to-[var(--color-accent-light)] bg-clip-text text-transparent">
              job match.
            </em>
          </h1>
          <p className="text-[var(--color-text-secondary)] text-lg leading-relaxed max-w-2xl mx-auto">
            Compare your resume with a role using the trained matching model.
            Get a fit score and see which listed skills match or are missing.
          </p>
        </div>
      </section>

      <section className="px-6 pb-20 -mt-2">
        <div className="max-w-5xl mx-auto grid lg:grid-cols-[0.9fr_1.1fr] gap-6 items-start">
          <form onSubmit={handleSubmit} className="glass-card p-6 md:p-8">
            <div className="flex items-start gap-4 mb-7">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[var(--color-cyan)]/20 to-[var(--color-cyan)]/5 border border-[var(--color-cyan)]/15 flex items-center justify-center shrink-0">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--color-cyan)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
              </div>
              <div>
                <h2 className="text-xl font-bold text-[var(--color-text-primary)]">Compare your profile</h2>
                <p className="text-sm text-[var(--color-text-secondary)] mt-1">Add a PDF resume and paste the full job description.</p>
              </div>
            </div>

            <label htmlFor="match-resume" className="block text-sm font-semibold text-[var(--color-text-primary)] mb-2">
              Resume (PDF)
            </label>
            {!file ? (
              <div
                onDrop={(event) => {
                  event.preventDefault();
                  setDragActive(false);
                  chooseFile(event.dataTransfer.files?.[0]);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onClick={() => inputRef.current?.click()}
                className={`rounded-xl border-2 border-dashed p-7 text-center cursor-pointer transition-all duration-300 ${
                  dragActive
                    ? "drag-active border-[var(--color-accent)] bg-[var(--color-accent-glow)]"
                    : "border-[var(--color-border)] hover:border-white/15 hover:bg-white/[0.02]"
                }`}
              >
                <input
                  ref={inputRef}
                  id="match-resume"
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={(event) => chooseFile(event.target.files?.[0])}
                  className="hidden"
                />
                <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-[var(--color-accent)]/10 border border-[var(--color-accent)]/10 flex items-center justify-center">
                  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent-light)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                </div>
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">Drop your resume here</p>
                <p className="text-xs text-[var(--color-text-muted)] mt-1">or click to browse PDF files</p>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-[var(--color-accent)]/20 bg-[var(--color-accent)]/5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--color-text-primary)] truncate">{file.name}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">{(file.size / 1024).toFixed(0)} KB</p>
                </div>
                <button type="button" onClick={clearResume} className="text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] px-2 py-1 rounded-lg hover:bg-white/5">
                  Remove
                </button>
              </div>
            )}

            <div className="mt-6">
              <div className="flex justify-between items-center mb-2">
                <label htmlFor="job-description" className="text-sm font-semibold text-[var(--color-text-primary)]">Job description</label>
                <span className="text-xs text-[var(--color-text-muted)] font-mono tabular-nums">{jobDescription.length} / 30000</span>
              </div>
              <textarea
                id="job-description"
                value={jobDescription}
                onChange={(event) => {
                  setJobDescription(event.target.value);
                  setResult(null);
                }}
                maxLength={30000}
                rows={9}
                placeholder="Paste the responsibilities, qualifications, and skills for the role..."
                className="w-full px-4 py-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-input)] text-[var(--color-text-primary)] text-sm leading-relaxed placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-[var(--color-border-focus)] focus:ring-2 focus:ring-[var(--color-accent)]/15 transition-all duration-200 resize-y"
              />
            </div>

            {error && (
              <div role="alert" className="mt-5 px-4 py-3 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)] text-sm animate-fade-in">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !file || !jobDescription.trim()}
              className="btn-glow w-full mt-5 inline-flex justify-center items-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-cyan)] text-white text-sm font-bold shadow-lg shadow-[var(--color-accent)]/20 hover:shadow-[var(--color-accent)]/35 hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 transition-all duration-200"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-[spin_0.6s_linear_infinite]" />
                  Calculating match…
                </>
              ) : (
                <>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/><path d="M8 11h6M11 8v6"/></svg>
                  Predict job match
                </>
              )}
            </button>
          </form>

          <div className="glass-card p-6 md:p-8 min-h-[430px]">
            {!result ? (
              <div className="h-full min-h-[370px] flex flex-col justify-center items-center text-center px-4">
                <div className="w-16 h-16 rounded-2xl bg-[var(--color-cyan)]/10 border border-[var(--color-cyan)]/15 flex items-center justify-center mb-5">
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--color-cyan)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v18"/><path d="M3 12h18"/><circle cx="12" cy="12" r="9"/></svg>
                </div>
                <h2 className="text-xl font-bold text-[var(--color-text-primary)]">Your match report will appear here</h2>
                <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed max-w-sm mt-2">
                  The model compares the resume and role text, then highlights detected skills that match and skills to strengthen.
                </p>
              </div>
            ) : (
              <div className="animate-fade-in-up">
                <div className="flex items-center justify-between gap-3 mb-7">
                  <div>
                    <p className="text-xs uppercase tracking-wider font-bold text-[var(--color-text-muted)]">Match report</p>
                    <h2 className="text-xl font-bold text-[var(--color-text-primary)] mt-1">Your job fit</h2>
                  </div>
                  <span className="px-3 py-1.5 rounded-full border border-[var(--color-cyan)]/20 bg-[var(--color-cyan)]/5 text-[var(--color-cyan)] text-xs font-bold">
                    {result.match_label}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-6 p-5 rounded-xl border border-[var(--color-border)] bg-white/[0.02]">
                  <div
                    role="img"
                    aria-label={`Match score ${result.match_percentage}%`}
                    className="w-36 h-36 rounded-full flex items-center justify-center shrink-0"
                    style={{ background: `conic-gradient(var(--color-cyan) ${result.match_percentage}%, var(--color-border) 0)` }}
                  >
                    <div className="w-[116px] h-[116px] rounded-full bg-[var(--color-bg-card)] flex flex-col items-center justify-center">
                      <span className="text-3xl font-extrabold text-[var(--color-text-primary)] font-mono tabular-nums">{result.match_percentage}%</span>
                      <span className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-text-muted)] mt-1">Match score</span>
                    </div>
                  </div>
                  <div className="text-center sm:text-left">
                    <p className="text-sm font-bold text-[var(--color-text-primary)]">{result.match_label}</p>
                    <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mt-2">
                      Use this score as a guide to tailor your resume. It reflects the model's comparison, not a hiring decision.
                    </p>
                    <p className="text-xs text-[var(--color-text-muted)] mt-3">Model: {result.model_name}</p>
                  </div>
                </div>

                <div className="mt-7">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Matched skills</h3>
                    <span className="text-xs text-[var(--color-success)] font-semibold">{result.matched_skills.length} found</span>
                  </div>
                  {result.matched_skills.length ? (
                    <div className="flex flex-wrap gap-2">
                      {result.matched_skills.map((skill) => (
                        <span key={skill} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-success-bg)] text-[var(--color-success)] border border-[var(--color-success-border)]">{skill}</span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-[var(--color-text-muted)]">No skills from the model vocabulary were detected in both texts.</p>
                  )}
                </div>

                <div className="mt-6">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Skills to strengthen</h3>
                    <span className="text-xs text-[var(--color-orange)] font-semibold">{result.missing_skills.length} to review</span>
                  </div>
                  {result.missing_skills.length ? (
                    <div className="flex flex-wrap gap-2">
                      {result.missing_skills.map((skill) => (
                        <span key={skill} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--color-orange-bg)] text-[var(--color-orange)] border border-[var(--color-orange)]/20">{skill}</span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-[var(--color-text-muted)]">No missing skills from the model vocabulary were detected.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
