"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { LocationSearchResult } from "@/lib/locations/provider";

export function LocationPicker({
  name,
  label,
  placeholder,
  value,
  onSelect,
  initialQuery = "",
  errors,
  lang = "en",
  excludeId = null,
}: {
  name: string;
  label: string;
  placeholder: string;
  value: LocationSearchResult | null;
  onSelect: (loc: LocationSearchResult | null) => void;
  initialQuery?: string;
  errors?: string[];
  lang?: "en" | "ta";
  excludeId?: string | null;
}) {
  const inputId = useId();
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState(value ? value.name_en : initialQuery);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<LocationSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Sync display text when external value changes
  useEffect(() => {
    if (value) {
      setQuery(lang === "ta" && value.name_ta ? `${value.name_en} · ${value.name_ta}` : value.name_en);
    }
  }, [value, lang]);

  // Pre-search if initialQuery >= 2 chars (e.g. came from homepage quick search)
  useEffect(() => {
    if (!value && initialQuery.trim().length >= 2) {
      setOpen(true);
    }
  }, [initialQuery, value]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Debounced search after 2+ characters
  useEffect(() => {
    const trimmed = query.trim();
    if (value && (trimmed === value.name_en || trimmed === `${value.name_en} · ${value.name_ta}`)) {
      return;
    }
    if (trimmed.length < 2) {
      setResults([]);
      setHasSearched(false);
      setLoading(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/locations/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setSearchError(lang === "ta" ? "தேடலில் தற்காலிக சிக்கல். மீண்டும் முயற்சிக்கவும்." : "Search temporarily unavailable. Please try again.");
          setResults([]);
          setHasSearched(true);
          return;
        }
        const json = (await res.json()) as { items?: LocationSearchResult[] };
        const items = (json.items ?? []).filter((item) => item.id !== excludeId);
        setResults(items);
        setHasSearched(true);
        setActiveIndex(items.length > 0 ? 0 : -1);
      } catch (err) {
        if ((err as { name?: string }).name !== "AbortError") {
          setSearchError(lang === "ta" ? "இணைப்புப் பிழை." : "Could not search locations.");
        }
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, value, excludeId, lang]);

  function handleSelect(loc: LocationSearchResult) {
    onSelect(loc);
    setQuery(lang === "ta" && loc.name_ta ? `${loc.name_en} · ${loc.name_ta}` : loc.name_en);
    setOpen(false);
    setHasSearched(false);
  }

  function handleClear() {
    onSelect(null);
    setQuery("");
    setResults([]);
    setHasSearched(false);
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const hasError = !!errors && errors.length > 0;

  return (
    <div ref={wrapRef} className={`field loc-picker ${hasError ? "has-error" : ""}`}>
      <label htmlFor={inputId}>{label}</label>
      <input type="hidden" name={name} value={value?.id ?? ""} />

      <div className="loc-input-wrap">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            if (query.trim().length >= 2 && !value) setOpen(true);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            if (value) onSelect(null);
            setOpen(next.trim().length >= 2);
          }}
          onKeyDown={handleKeyDown}
        />
        {(query || value) && (
          <button
            type="button"
            className="loc-clear-btn"
            onClick={handleClear}
            aria-label={lang === "ta" ? "அழிக்கவும்" : "Clear selection"}
          >
            ✕
          </button>
        )}
      </div>

      {value ? (
        <p className="field-hint loc-selected-badge">
          ✓ {value.name_en}
          {value.name_ta ? ` (${value.name_ta})` : ""} · {value.district}
          {value.ds_division ? ` · ${value.ds_division}` : ""}
        </p>
      ) : (
        <p className="field-hint">
          {lang === "ta"
            ? "தமிழ் அல்லது ஆங்கிலத்தில் குறைந்தது 2 எழுத்துகள் தட்டச்சு செய்யவும்"
            : "Type at least 2 characters in English or Tamil"}
        </p>
      )}

      {hasError && (
        <p className="field-error" role="alert">
          {errors[0]}
        </p>
      )}

      {open && query.trim().length >= 2 && !value && (
        <div id={listId} role="listbox" className="loc-dropdown">
          {loading && (
            <div className="loc-status">
              {lang === "ta" ? "ஊர்கள் தேடப்படுகின்றன…" : "Searching verified towns and villages…"}
            </div>
          )}
          {!loading && searchError && <div className="loc-status loc-status-err">{searchError}</div>}
          {!loading && !searchError && hasSearched && results.length === 0 && (
            <div className="loc-status">
              {lang === "ta"
                ? "பொருத்தமான ஊர் கிடைக்கவில்லை (No matches found)"
                : "No matches found in the verified service corridor."}
            </div>
          )}
          {!loading &&
            results.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`loc-option ${idx === activeIndex ? "active" : ""}`}
                onClick={() => handleSelect(item)}
              >
                <div className="loc-opt-main">
                  <strong>{item.name_en}</strong>
                  {item.name_ta && <span className="loc-opt-ta">{item.name_ta}</span>}
                </div>
                <div className="loc-opt-meta">
                  <span>
                    {item.district}
                    {item.ds_division ? ` · ${item.ds_division}` : ""}
                  </span>
                  <span className={`loc-role-tag ${item.corridor_role === "main_route" ? "main" : "nearby"}`}>
                    {item.corridor_role === "main_route"
                      ? lang === "ta"
                        ? "முதன்மை வழி"
                        : "Main route"
                      : lang === "ta"
                        ? "அருகிலுள்ள ஊர்"
                        : "Nearby village"}
                  </span>
                </div>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
