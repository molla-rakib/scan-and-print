"use client"

import { useSyncExternalStore } from "react"
import { dhakaDay } from "@/lib/constants"

// Which announcement was closed on which day, "<version>|<YYYY-MM-DD>". Kept in this browser only.
const STORAGE_KEY = "mudron-announcement-closed"
const CHANGE_EVENT = "mudron-announcement-change"

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener("storage", onChange)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

function readClosed() {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function shouldShow(version: string, endsAt: string | null) {
  if (endsAt && Date.now() > Date.parse(endsAt)) return false
  return readClosed() !== `${version}|${dhakaDay()}`
}

/**
 * Whether to show the announcement: hidden on the server and until the browser has checked, hidden after its
 * end date, and hidden for the rest of the day (Dhaka) once closed; a new version shows again at once.
 */
export function useAnnouncementVisibility(version: string, endsAt: string | null) {
  const visible = useSyncExternalStore(subscribe, () => shouldShow(version, endsAt), () => false)

  function close() {
    try {
      localStorage.setItem(STORAGE_KEY, `${version}|${dhakaDay()}`)
    } catch {
      // Private mode without storage: it simply shows again on the next page load.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  return { visible, close }
}
