"use client";

import { useState } from "react";
import { saveLocation, toggleLocationStatus } from "@/app/actions/admin";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useActionForm } from "./useActionForm";
import type { ServiceLocation } from "@/lib/types";

function slugify(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function AdminLocationForm({ editing, onDone }: { editing?: ServiceLocation | null; onDone?: () => void }) {
  const { state, pending, onSubmit } = useActionForm(saveLocation);
  const [nameEn, setNameEn] = useState(editing?.name_en ?? "");
  const [slug, setSlug] = useState(editing?.slug ?? "");
  const [slugManual, setSlugManual] = useState(!!editing);
  const fe = state.fieldErrors ?? {};

  return (
    <form onSubmit={onSubmit} className="form-stack">
      {editing?.id && <input type="hidden" name="id" value={editing.id} />}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && (
        <Alert tone="success">
          {state.message}{" "}
          {onDone && (
            <button type="button" className="btn btn-link" onClick={onDone}>
              Close
            </button>
          )}
        </Alert>
      )}

      <div className="grid-2">
        <Field label="English name" name="name_en" errors={fe.name_en}>
          <input
            id="loc_name_en"
            name="name_en"
            value={nameEn}
            onChange={(e) => {
              setNameEn(e.target.value);
              if (!slugManual) setSlug(slugify(e.target.value));
            }}
            placeholder="e.g. Palugamam"
            required
          />
        </Field>
        <Field label="Tamil name (தமிழ்)" name="name_ta" errors={fe.name_ta}>
          <input id="loc_name_ta" name="name_ta" defaultValue={editing?.name_ta ?? ""} placeholder="e.g. பழுகாமம்" />
        </Field>
        <Field label="URL slug (unique)" name="slug" errors={fe.slug}>
          <input
            id="loc_slug"
            name="slug"
            value={slug}
            onChange={(e) => {
              setSlugManual(true);
              setSlug(e.target.value);
            }}
            required
          />
        </Field>
        <Field label="Spelling variants (comma-separated)" name="alt_names_text" errors={fe.alt_names_text}>
          <input
            id="loc_alt_names"
            name="alt_names_text"
            defaultValue={(editing?.alt_names ?? []).join(", ")}
            placeholder="e.g. Palukamam, Palugamam East"
          />
        </Field>
        <Field label="District" name="district" errors={fe.district}>
          <select id="loc_district" name="district" defaultValue={editing?.district ?? "Batticaloa"}>
            <option value="Batticaloa">Batticaloa</option>
            <option value="Ampara">Ampara</option>
          </select>
        </Field>
        <Field label="DS Division" name="ds_division" errors={fe.ds_division}>
          <input id="loc_ds" name="ds_division" defaultValue={editing?.ds_division ?? ""} placeholder="e.g. Manmunai Pattu" />
        </Field>
        <Field label="Corridor role" name="corridor_role" errors={fe.corridor_role}>
          <select id="loc_role" name="corridor_role" defaultValue={editing?.corridor_role ?? "nearby_connected"}>
            <option value="main_route">Main route</option>
            <option value="nearby_connected">Nearby connected village</option>
          </select>
        </Field>
        <Field label="Settlement type" name="place_type" errors={fe.place_type}>
          <select id="loc_type" name="place_type" defaultValue={editing?.place_type ?? "village"}>
            <option value="village">Village</option>
            <option value="town">Town</option>
            <option value="suburb">Suburb</option>
            <option value="city">City</option>
            <option value="hamlet">Hamlet</option>
            <option value="neighbourhood">Neighbourhood</option>
            <option value="junction">Junction</option>
          </select>
        </Field>
        <Field label="Latitude (WGS84)" name="latitude" errors={fe.latitude}>
          <input id="loc_lat" name="latitude" type="number" step="0.000001" defaultValue={editing?.latitude ?? ""} placeholder="7.550000" required />
        </Field>
        <Field label="Longitude (WGS84)" name="longitude" errors={fe.longitude}>
          <input id="loc_lon" name="longitude" type="number" step="0.000001" defaultValue={editing?.longitude ?? ""} placeholder="81.780000" required />
        </Field>
        <Field label="Verification provider" name="provider" errors={fe.provider}>
          <input id="loc_provider" name="provider" defaultValue={editing?.provider ?? "admin_manual"} />
        </Field>
        <Field label="Provider Place ID (optional)" name="provider_place_id" errors={fe.provider_place_id}>
          <input id="loc_pid" name="provider_place_id" defaultValue={editing?.provider_place_id ?? ""} placeholder="e.g. osm:node:12345" />
        </Field>
      </div>

      <input type="hidden" name="is_active" value={editing ? String(editing.is_active) : "true"} />

      <div className="btn-row">
        <SubmitButton pending={pending} pendingText="Saving…" className="btn btn-teal">
          {editing ? "Update location" : "Add location"}
        </SubmitButton>
        {onDone && (
          <button type="button" className="btn btn-outline" onClick={onDone}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export function LocationRowActions({ loc }: { loc: ServiceLocation }) {
  const { state, pending, onSubmit } = useActionForm(toggleLocationStatus);
  const [editing, setEditing] = useState(false);

  return (
    <div>
      <div className="btn-row">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing((v) => !v)}>
          {editing ? "Close" : "Edit"}
        </button>
        <form onSubmit={onSubmit}>
          <input type="hidden" name="id" value={loc.id} />
          <input type="hidden" name="is_active" value={loc.is_active ? "false" : "true"} />
          <SubmitButton
            pending={pending}
            pendingText="…"
            className={loc.is_active ? "btn btn-outline-danger btn-sm" : "btn btn-teal btn-sm"}
          >
            {loc.is_active ? "Deactivate" : "Activate"}
          </SubmitButton>
        </form>
      </div>
      {state.error && <span className="field-error">{state.error}</span>}
      {editing && (
        <div className="panel" style={{ marginTop: 12, padding: 16 }}>
          <AdminLocationForm editing={loc} onDone={() => setEditing(false)} />
        </div>
      )}
    </div>
  );
}
