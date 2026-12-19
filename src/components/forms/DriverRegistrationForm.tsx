"use client";

import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  applicationFileLabels,
  applicationFileSlots,
  requiredApplicationFileSlots,
  type ApplicationFileSlot,
} from "@/lib/driver-applications";
import type { VehicleCategory } from "@/lib/types";

type DraftSession = { id: string; accessCode: string };
type ApplicationResult = { reference: string; accessCode: string };
type FileInfo = { name: string; contentType: string; size: number };

const steps = ["Personal & vehicle", "Documents & photos", "Availability"];
const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function isRequiredFile(slot: ApplicationFileSlot): boolean {
  return requiredApplicationFileSlots.includes(slot);
}

function isPhotoSlot(slot: ApplicationFileSlot): boolean {
  return !slot.startsWith("license_") && !slot.startsWith("nic_");
}

function uploadFile(
  draft: DraftSession,
  slot: ApplicationFileSlot,
  file: File,
  onProgress: (progress: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const form = new FormData();
    form.set("applicationId", draft.id);
    form.set("accessCode", draft.accessCode);
    form.set("slot", slot);
    form.set("file", file);
    request.open("POST", "/api/driver-applications/upload");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      let response: { error?: string } = {};
      try {
        response = request.responseText ? JSON.parse(request.responseText) as { error?: string } : {};
      } catch {
        reject(new Error("Could not read the upload response. Please try again."));
        return;
      }
      if (request.status >= 200 && request.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(response.error ?? "Could not upload this file."));
      }
    };
    request.onerror = () => reject(new Error("Network error while uploading. Check your connection and try again."));
    request.onabort = () => reject(new Error("Upload was cancelled."));
    request.send(form);
  });
}

export function DriverRegistrationForm({ categories }: { categories: VehicleCategory[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const draftRef = useRef<DraftSession | null>(null);
  const uploadedRef = useRef(new Set<ApplicationFileSlot>());
  const [step, setStep] = useState(0);
  const [files, setFiles] = useState<Partial<Record<ApplicationFileSlot, File>>>({});
  const [fileErrors, setFileErrors] = useState<Partial<Record<ApplicationFileSlot, string>>>({});
  const [previews, setPreviews] = useState<Partial<Record<ApplicationFileSlot, string>>>({});
  const [progress, setProgress] = useState<Partial<Record<ApplicationFileSlot, number>>>({});
  const [activeUpload, setActiveUpload] = useState<ApplicationFileSlot | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ApplicationResult | null>(null);

  useEffect(() => {
    const urls: Partial<Record<ApplicationFileSlot, string>> = {};
    for (const [slot, file] of Object.entries(files) as [ApplicationFileSlot, File][]) {
      if (file.type.startsWith("image/")) urls[slot] = URL.createObjectURL(file);
    }
    setPreviews(urls);
    return () => Object.values(urls).forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  function chooseFile(slot: ApplicationFileSlot, event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    const photo = isPhotoSlot(slot);
    const allowed = photo ? ["image/jpeg", "image/png"] : ["image/jpeg", "image/png", "application/pdf"];
    if (!allowed.includes(file.type)) {
      setFileErrors((current) => ({ ...current, [slot]: photo ? "Choose a JPG or PNG image." : "Choose a JPG, PNG or PDF file." }));
      event.currentTarget.value = "";
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setFileErrors((current) => ({ ...current, [slot]: "Files must be 3 MB or smaller." }));
      event.currentTarget.value = "";
      return;
    }
    setFileErrors((current) => ({ ...current, [slot]: undefined }));
    setFiles((current) => ({ ...current, [slot]: file }));
    setProgress((current) => ({ ...current, [slot]: 0 }));
    uploadedRef.current.delete(slot);
  }

  function validateStep(targetStep: number): boolean {
    const form = formRef.current;
    if (!form) return false;
    setError("");

    if (targetStep === 0 || targetStep === 2) {
      const section = form.querySelector<HTMLElement>(`[data-step="${targetStep}"]`);
      const invalid = section?.querySelector<HTMLElement>("input:invalid, select:invalid, textarea:invalid");
      if (invalid instanceof HTMLInputElement || invalid instanceof HTMLSelectElement || invalid instanceof HTMLTextAreaElement) {
        invalid.reportValidity();
        return false;
      }
    }
    if (targetStep === 1) {
      const missing = requiredApplicationFileSlots.find((slot) => !files[slot]);
      if (missing) {
        setError(`Please add ${applicationFileLabels[missing].toLowerCase()}.`);
        return false;
      }
      if (Object.values(fileErrors).some(Boolean)) {
        setError("Please fix the file upload errors before continuing.");
        return false;
      }
    }
    if (targetStep === 2) {
      const data = new FormData(form);
      if (data.getAll("service_type").length === 0) {
        setError("Choose airport pickup, airport drop, or both.");
        return false;
      }
      if (data.getAll("available_days").length === 0) {
        setError("Choose at least one available day.");
        return false;
      }
      if (data.get("terms_accepted") !== "on" || data.get("accuracy_confirmed") !== "on") {
        setError("Please accept the terms and confirm your information is accurate.");
        return false;
      }
    }
    return true;
  }

  async function submitApplication() {
    if (submitting || !formRef.current) return;
    if (!validateStep(0)) {
      setStep(0);
      return;
    }
    if (!validateStep(1)) {
      setStep(1);
      return;
    }
    if (!validateStep(2)) return;
    if (!categories.length) {
      setError("Vehicle types are temporarily unavailable. Please try again later.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      if (!draftRef.current) {
        const init = await fetch("/api/driver-applications/initiate", { method: "POST" });
        const draftResponse = await init.json() as { id?: string; accessCode?: string; error?: string };
        if (!init.ok || !draftResponse.id || !draftResponse.accessCode) {
          throw new Error(draftResponse.error ?? "Could not start your application. Please try again.");
        }
        draftRef.current = { id: draftResponse.id, accessCode: draftResponse.accessCode };
      }
      const draft = draftRef.current;
      for (const slot of applicationFileSlots) {
        const file = files[slot];
        if (!file || uploadedRef.current.has(slot)) continue;
        setActiveUpload(slot);
        await uploadFile(draft, slot, file, (value) => setProgress((current) => ({ ...current, [slot]: value })));
        uploadedRef.current.add(slot);
      }
      setActiveUpload(null);

      const formData = new FormData(formRef.current);
      const days = formData.getAll("available_days").filter((value): value is string => typeof value === "string");
      const serviceTypes = formData.getAll("service_type");
      const preferredAreas = String(formData.get("preferred_service_areas") ?? "")
        .split(/[,\n]/)
        .map((area) => area.trim())
        .filter(Boolean);
      const response = await fetch("/api/driver-applications/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: draft.id,
          accessCode: draft.accessCode,
          full_name: formData.get("full_name"),
          phone: formData.get("phone"),
          whatsapp_number: formData.get("whatsapp_number"),
          home_area: formData.get("home_area"),
          vehicle_category_id: formData.get("vehicle_category_id"),
          vehicle_seat_capacity: Number(formData.get("vehicle_seat_capacity")),
          vehicle_registration_number: formData.get("vehicle_registration_number"),
          vehicle_make_model: formData.get("vehicle_make_model"),
          airport_pickup: serviceTypes.includes("airport_pickup"),
          airport_drop: serviceTypes.includes("airport_drop"),
          preferred_service_areas: preferredAreas,
          available_days: days,
          terms_accepted: formData.get("terms_accepted") === "on",
          accuracy_confirmed: formData.get("accuracy_confirmed") === "on",
          website: formData.get("website") ?? "",
        }),
      });
      const submission = await response.json() as ApplicationResult & { error?: string };
      if (!response.ok || !submission.reference || !submission.accessCode) {
        throw new Error(submission.error ?? "Could not submit your application. Please try again.");
      }
      setResult(submission);
    } catch (reason) {
      setActiveUpload(null);
      setError(reason instanceof Error ? reason.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <section className="driver-success" role="status" aria-live="polite">
        <div className="driver-success-mark" aria-hidden="true">✓</div>
        <p className="eyebrow">Application received</p>
        <h2>Your application has been submitted successfully. Our team will review your details and contact you.</h2>
        <div className="driver-reference">
          <span>Application reference</span>
          <strong>{result.reference}</strong>
        </div>
        <div className="driver-access-code">
          <strong>Save your private status access code</strong>
          <code>{result.accessCode}</code>
          <small>You will need both this code and your application reference to securely check your status.</small>
        </div>
        <a className="btn btn-teal" href={`/driver-status?reference=${encodeURIComponent(result.reference)}`}>Check application status</a>
      </section>
    );
  }

  return (
    <div className="driver-registration-card">
      <ol className="driver-stepper" aria-label="Application progress">
        {steps.map((label, index) => (
          <li key={label} className={index === step ? "current" : index < step ? "done" : ""}>
            <button type="button" onClick={() => index < step && setStep(index)} aria-current={index === step ? "step" : undefined}>
              <span>{index < step ? "✓" : index + 1}</span>{label}
            </button>
          </li>
        ))}
      </ol>
      <form ref={formRef} className="driver-registration-form" noValidate onSubmit={(event: FormEvent) => event.preventDefault()}>
        {error && <div className="alert alert-error" role="alert">{error}</div>}

        <section data-step="0" hidden={step !== 0}>
          <div className="driver-form-heading"><span>01</span><div><h2>Personal details</h2><p>Tell us how to reach you.</p></div></div>
          <div className="grid-2">
            <div className="field"><label htmlFor="driver-name">Full name</label><input id="driver-name" name="full_name" autoComplete="name" required minLength={2} maxLength={100} /></div>
            <div className="field"><label htmlFor="driver-phone">Mobile number</label><input id="driver-phone" name="phone" type="tel" autoComplete="tel" placeholder="077 123 4567" required /></div>
            <div className="field"><label htmlFor="driver-whatsapp">WhatsApp number</label><input id="driver-whatsapp" name="whatsapp_number" type="tel" placeholder="077 123 4567" required /></div>
            <div className="field"><label htmlFor="driver-area">Home town / area</label><input id="driver-area" name="home_area" autoComplete="address-level2" placeholder="e.g. Batticaloa" required minLength={2} maxLength={100} /></div>
          </div>
          <div className="driver-form-heading"><span>02</span><div><h2>Vehicle details</h2><p>Share the vehicle you plan to drive.</p></div></div>
          <div className="grid-2">
            <div className="field"><label htmlFor="driver-category">Vehicle type</label>
              <select id="driver-category" name="vehicle_category_id" defaultValue="" required>
                <option value="" disabled>Select a vehicle type</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="driver-registration">Vehicle registration number</label><input id="driver-registration" name="vehicle_registration_number" placeholder="e.g. EP CAB-1234" required minLength={3} maxLength={24} /></div>
            <div className="field span-2"><label htmlFor="driver-model">Vehicle brand and model</label><input id="driver-model" name="vehicle_make_model" placeholder="e.g. Toyota Prius" required minLength={2} maxLength={100} /></div>
            <div className="field"><label htmlFor="driver-seats">Passenger seat capacity</label><input id="driver-seats" name="vehicle_seat_capacity" type="number" min={1} max={60} placeholder="e.g. 3 passenger seats" required /></div>
          </div>
          <div className="driver-step-actions"><button type="button" className="btn btn-teal" onClick={() => validateStep(0) && setStep(1)}>Continue to documents <span aria-hidden="true">→</span></button></div>
        </section>

        <section data-step="1" hidden={step !== 1}>
          <div className="driver-form-heading"><span>03</span><div><h2>Documents and photos</h2><p>Clear photos help our team verify your details. JPG, PNG or PDF, up to 3 MB per file.</p></div></div>
          <div className="driver-file-grid">
            {applicationFileSlots.map((slot) => {
              const file = files[slot];
              const photo = isPhotoSlot(slot);
              return (
                <div className={`driver-upload ${fileErrors[slot] ? "has-error" : ""}`} key={slot}>
                  <label htmlFor={`file-${slot}`}>
                    <span className="driver-upload-icon" aria-hidden="true">{photo ? "▧" : "＋"}</span>
                    <strong>{applicationFileLabels[slot]}{isRequiredFile(slot) ? <em>Required</em> : <small>Optional</small>}</strong>
                    <span>{file ? file.name : photo ? "Add a clear photo" : "Upload front or back image"}</span>
                  </label>
                  <input
                    id={`file-${slot}`}
                    type="file"
                    accept={photo ? "image/jpeg,image/png" : "image/jpeg,image/png,application/pdf"}
                    capture={photo ? "environment" : undefined}
                    onChange={(event) => chooseFile(slot, event)}
                  />
                  {previews[slot] && <img className="driver-upload-preview" src={previews[slot]} alt={`Preview of ${applicationFileLabels[slot].toLowerCase()}`} />}
                  {fileErrors[slot] && <span className="field-error" role="alert">{fileErrors[slot]}</span>}
                  {file && !fileErrors[slot] && <span className="driver-file-meta">{Math.max(1, Math.round(file.size / 1024))} KB · {file.type.split("/")[1]?.toUpperCase()}</span>}
                  {progress[slot] !== undefined && progress[slot]! > 0 && (
                    <div className="driver-upload-progress" aria-label={`${progress[slot]}% uploaded`}>
                      <span style={{ width: `${progress[slot]}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="driver-privacy-note">Identity documents are stored privately and can only be opened by authorized CeylonGo administrators.</p>
          <div className="driver-step-actions">
            <button type="button" className="btn btn-outline" onClick={() => setStep(0)}>Back</button>
            <button type="button" className="btn btn-teal" onClick={() => validateStep(1) && setStep(2)}>Continue to availability <span aria-hidden="true">→</span></button>
          </div>
        </section>

        <section data-step="2" hidden={step !== 2}>
          <div className="driver-form-heading"><span>04</span><div><h2>Availability and confirmation</h2><p>Tell us where and when you would like to provide transfers.</p></div></div>
          <fieldset className="driver-choice-group">
            <legend>Airport services <span>Choose at least one</span></legend>
            <label><input type="checkbox" name="service_type" value="airport_pickup" /> Airport pickup</label>
            <label><input type="checkbox" name="service_type" value="airport_drop" /> Airport drop</label>
          </fieldset>
          <div className="field">
            <label htmlFor="driver-service-areas">Preferred service areas</label>
            <textarea id="driver-service-areas" name="preferred_service_areas" rows={3} placeholder="e.g. Batticaloa, Ampara, Akkaraipattu" required minLength={2} maxLength={800} />
            <p className="field-hint">Separate towns or areas with commas.</p>
          </div>
          <fieldset className="driver-choice-group">
            <legend>Available days <span>Choose all that apply</span></legend>
            <div className="driver-days">
              {weekdays.map((day) => <label key={day}><input type="checkbox" name="available_days" value={day} />{day}</label>)}
            </div>
          </fieldset>
          <label className="driver-confirmation"><input type="checkbox" name="terms_accepted" required /><span>I have read and agree to the CeylonGo partner terms and conditions.</span></label>
          <label className="driver-confirmation"><input type="checkbox" name="accuracy_confirmed" required /><span>I confirm that the information and documents I provided are accurate.</span></label>
          <div className="driver-honeypot" aria-hidden="true"><label htmlFor="driver-website">Website</label><input id="driver-website" name="website" tabIndex={-1} autoComplete="off" /></div>
          {submitting && (
            <div className="driver-upload-status" role="status" aria-live="polite">
              <strong>{activeUpload ? `Uploading ${applicationFileLabels[activeUpload].toLowerCase()}` : "Submitting your application"}</strong>
              {activeUpload && <progress max={100} value={progress[activeUpload] ?? 0} />}
              <span>{activeUpload ? `${progress[activeUpload] ?? 0}% uploaded` : "Please keep this page open."}</span>
            </div>
          )}
          <div className="driver-step-actions">
            <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>Back</button>
            <button type="button" className="btn btn-teal btn-lg" onClick={submitApplication} disabled={submitting}>
              {submitting ? <><span className="spinner" /> Submitting your application…</> : "Submit application"}
            </button>
          </div>
        </section>
      </form>
      <p className="driver-status-link">Already applied? <a href="/driver-status">Check your application status</a></p>
    </div>
  );
}
