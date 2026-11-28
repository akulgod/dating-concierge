"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { accountEnv } from "@/lib/auth/env";
import { authPort } from "@/lib/auth/server";
import { logEvent } from "@/lib/core/log-event";
import { PROFILE_FIELDS, PROFILES_PATH, type ProfileActionState } from "@/lib/core/profiles";
import { createProfile, deleteProfile as deleteProfileRow, updateProfile } from "@/lib/db/profiles";
import { handleDeleteProfile, handleSaveProfile } from "@/lib/flows/profiles";

// The flows catch their own errors, so there is no try here and the redirect can throw freely.

export async function saveProfile(_prev: ProfileActionState, formData: FormData): Promise<ProfileActionState> {
  const r = await handleSaveProfile(
    { available: accountEnv().available, auth: await authPort(), create: createProfile, update: updateProfile, log: logEvent },
    {
      id: formData.get(PROFILE_FIELDS.id),
      kind: formData.get(PROFILE_FIELDS.kind),
      name: formData.get(PROFILE_FIELDS.name),
      interests: formData.getAll(PROFILE_FIELDS.interest),
    },
  );
  if (r.kind === "signed_out") redirect(PROFILES_PATH);
  if (r.kind === "saved" || r.kind === "not_found") refresh();
  return r;
}

export async function deleteProfile(_prev: ProfileActionState, formData: FormData): Promise<ProfileActionState> {
  const r = await handleDeleteProfile(
    { available: accountEnv().available, auth: await authPort(), remove: deleteProfileRow, log: logEvent },
    { id: formData.get(PROFILE_FIELDS.id) },
  );
  if (r.kind === "signed_out") redirect(PROFILES_PATH);
  if (r.kind === "deleted" || r.kind === "not_found") refresh();
  return r;
}
