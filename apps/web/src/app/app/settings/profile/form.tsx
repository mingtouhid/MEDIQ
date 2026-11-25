"use client";

import { useActionState } from "react";
import { updateProfile, type ProfileState } from "./actions";
import { inputClass } from "@/components/ui/auth-card";
import { Button } from "@/components/ui/button";
import { interestOptions } from "@/config/interests";

type Profile = { display_name: string; institution: string | null; training_year: number | null; interests: string[] };

export function ProfileForm({ profile, isResident, disabled }: { profile: Profile; isResident: boolean; disabled: boolean }) {
  const [state, action, pending] = useActionState<ProfileState, FormData>(updateProfile, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <div>
        <label htmlFor="display_name" className="mb-1.5 block text-sm font-medium">Display name</label>
        <input id="display_name" name="display_name" defaultValue={profile.display_name} autoComplete="name" className={inputClass} disabled={disabled} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="institution" className="mb-1.5 block text-sm font-medium">Institution (optional)</label>
          <input id="institution" name="institution" defaultValue={profile.institution ?? ""} autoComplete="organization" className={inputClass} disabled={disabled} />
        </div>
        {isResident && (
          <div>
            <label htmlFor="training_year" className="mb-1.5 block text-sm font-medium">Training year (optional)</label>
            <select id="training_year" name="training_year" defaultValue={profile.training_year ?? ""} className={inputClass} disabled={disabled}>
              <option value="">Prefer not to say</option>
              {[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>Year {y}</option>)}
            </select>
          </div>
        )}
      </div>
      <fieldset>
        <legend className="text-sm font-medium">Areas of interest</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {interestOptions.map((i) => (
            <label key={i} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-3.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:checked]:text-accent-strong">
              <input type="checkbox" name="interests" value={i} defaultChecked={profile.interests.includes(i)} className="sr-only" disabled={disabled} />
              {i}
            </label>
          ))}
        </div>
      </fieldset>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-accent-strong">Profile saved.</p>}
      <Button type="submit" disabled={disabled || pending}>{pending ? "Saving…" : "Save profile"}</Button>
    </form>
  );
}
