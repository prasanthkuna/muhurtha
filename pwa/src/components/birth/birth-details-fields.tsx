"use client";

import { LocationPicker } from "@/components/location/location-picker";
import { MuhField, MuhInput, MuhSegment, MuhSelect } from "@/components/ui/form-fields";
import { TIME_BUCKETS } from "@/lib/chart-profiles";
import { NAKSHATRAS } from "@/lib/nakshatras";
import { nakLabel } from "@/lib/messages-bond";
import type { ResolvedPlace } from "@/lib/location/resolved-place";
import { useLocale } from "@/context/locale-context";
import { useEffect, useState } from "react";

export type BirthDetailsValues = {
  displayName: string;
  dateOfBirth: string;
  birthPlace: ResolvedPlace | null;
  currentPlace: ResolvedPlace | null;
  /** "" until the user picks: a rough window, an exact time, or "Don't know my time". */
  timeMode: "" | "bucket" | "exact" | "unknown";
  timeBucket: string;
  exactTime: string;
  janmaNakshatra: string;
};

export type BirthTimeMode = BirthDetailsValues["timeMode"];

/** The message key to show when the birth-time choice is incomplete, else null. */
export function birthTimeError(v: Pick<BirthDetailsValues, "timeMode" | "timeBucket" | "exactTime">): string | null {
  if (v.timeMode === "exact") return v.exactTime ? null : "onboarding.exactRequired";
  if (v.timeMode === "bucket") return v.timeBucket && v.timeBucket !== "unknown" ? null : "onboarding.timeRequired";
  if (v.timeMode === "unknown") return null;
  return "onboarding.timeRequired";
}

/** What to store as time_bucket: the window, "unknown" for Don't know, null for an exact time. */
export function birthTimeBucket(v: Pick<BirthDetailsValues, "timeMode" | "timeBucket">): string | null {
  if (v.timeMode === "bucket") return v.timeBucket || null;
  if (v.timeMode === "unknown") return "unknown";
  return null;
}

export function BirthDetailsFields({
  values,
  onChange,
  showName = true,
  nameLabel,
  showCurrentPlace = true,
  syncBirthFromCurrent = true,
  detectBirthPlace = true,
}: {
  values: BirthDetailsValues;
  onChange: (patch: Partial<BirthDetailsValues>) => void;
  showName?: boolean;
  nameLabel?: string;
  showCurrentPlace?: boolean;
  syncBirthFromCurrent?: boolean;
  /** Off for partner/friend forms: never auto-detect (or offer) the owner's location. */
  detectBirthPlace?: boolean;
}) {
  const { t, locale } = useLocale();
  const [birthUnlinked, setBirthUnlinked] = useState(false);

  useEffect(() => {
    if (!syncBirthFromCurrent || birthUnlinked) return;
    if (values.currentPlace && !values.birthPlace) {
      onChange({ birthPlace: values.currentPlace });
    }
  }, [values.currentPlace, values.birthPlace, syncBirthFromCurrent, birthUnlinked, onChange]);

  return (
    <div className="space-y-4">
      {showName ? (
        <MuhField label={nameLabel ?? t("onboarding.name")} htmlFor="birth-name">
          <MuhInput
            id="birth-name"
            value={values.displayName}
            onChange={(e) => onChange({ displayName: e.target.value })}
            autoComplete="name"
          />
        </MuhField>
      ) : null}

      <MuhField label={t("onboarding.dob")} htmlFor="birth-dob">
        <MuhInput
          id="birth-dob"
          type="date"
          value={values.dateOfBirth}
          max={new Date().toISOString().slice(0, 10)}
          onChange={(e) => onChange({ dateOfBirth: e.target.value })}
        />
      </MuhField>

      {showCurrentPlace ? (
        <LocationPicker
          label={t("onboarding.currentCity")}
          value={values.currentPlace}
          onChange={(currentPlace) => onChange({ currentPlace })}
          autoDetect
        />
      ) : null}

      <LocationPicker
        label={t("onboarding.birthPlace")}
        value={values.birthPlace}
        onChange={(birthPlace) => {
          setBirthUnlinked(true);
          onChange({ birthPlace });
        }}
        autoDetect={!showCurrentPlace && detectBirthPlace}
        allowDetect={detectBirthPlace}
      />

      {showCurrentPlace && syncBirthFromCurrent && !birthUnlinked ? (
        <button
          type="button"
          className="text-xs font-medium text-gold-text"
          onClick={() => setBirthUnlinked(true)}
        >
          {t("onboarding.bornElsewhere")}
        </button>
      ) : null}

      <div className="space-y-2">
        <span className="text-xs font-medium text-ink-tertiary">{t("onboarding.birthTime")}</span>
        <MuhSegment
          value={values.timeMode}
          onChange={(id) => onChange({ timeMode: id as BirthTimeMode })}
          options={[
            { id: "exact", label: t("onboarding.exactTime") },
            { id: "bucket", label: t("onboarding.timeWindow") },
            { id: "unknown", label: t("onboarding.dontKnow") },
          ]}
        />
        {values.timeMode === "bucket" ? (
          <MuhSelect
            aria-label={t("onboarding.pickWindow")}
            value={values.timeBucket === "unknown" ? "" : values.timeBucket}
            onChange={(e) => onChange({ timeBucket: e.target.value })}
          >
            <option value="" disabled>
              {t("onboarding.pickWindow")}
            </option>
            {TIME_BUCKETS.filter((b) => b.value !== "unknown").map((b) => (
              <option key={b.value} value={b.value}>
                {t(b.key)}
              </option>
            ))}
          </MuhSelect>
        ) : values.timeMode === "exact" ? (
          <MuhInput type="time" value={values.exactTime} onChange={(e) => onChange({ exactTime: e.target.value })} />
        ) : values.timeMode === "unknown" ? (
          <p className="text-xs leading-relaxed text-ink-secondary" data-testid="time-unknown-note">
            {t("onboarding.unknownNote")}
          </p>
        ) : null}
      </div>

      <MuhField label={t("onboarding.nakshatra")} htmlFor="birth-nak">
        <MuhSelect
          id="birth-nak"
          value={values.janmaNakshatra}
          onChange={(e) => onChange({ janmaNakshatra: e.target.value })}
        >
          <option value="">{t("onboarding.nakshatraSkip")}</option>
          {NAKSHATRAS.map((n) => (
            <option key={n} value={n}>
              {locale === "en" ? n : `${nakLabel(n, locale)} (${n})`}
            </option>
          ))}
        </MuhSelect>
      </MuhField>
    </div>
  );
}
