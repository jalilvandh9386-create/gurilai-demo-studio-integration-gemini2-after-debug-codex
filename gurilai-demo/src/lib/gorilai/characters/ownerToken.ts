"use client";

let inMemoryOwnerToken: string | null = null;

/**
 * Keeps the legacy character owner token strictly in runtime memory (never localStorage).
 */
export function getSavedOwnerToken(): string | null {
  return inMemoryOwnerToken;
}

export function saveOwnerToken(token: string | undefined | null): void {
  if (!token || !token.trim()) return;
  inMemoryOwnerToken = token.trim();
}

export function getOwnerAuthHeaders(): Record<string, string> {
  return inMemoryOwnerToken ? { "x-gurilai-owner-token": inMemoryOwnerToken } : {};
}
