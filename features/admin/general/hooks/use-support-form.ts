"use client"

import { useRef, useState } from "react"
import { useAction } from "@/components/use-action"
import { MAX_SUPPORT_NUMBERS } from "@/lib/constants"
import { updateSupport } from "../actions"

export type SupportInitial = { whatsapp: { number: string; label: string }[]; message: string }
type Row = { id: number; number: string; label: string }

/** Support numbers form: add, remove, edit, and make one the main number (it moves to the top). */
export function useSupportForm(initial: SupportInitial) {
  const { pending, run } = useAction()
  const [rows, setRows] = useState<Row[]>(() => initial.whatsapp.map((w, id) => ({ id, ...w })))
  const [message, setMessage] = useState(initial.message)
  const nextId = useRef(initial.whatsapp.length)

  const update = (id: number, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const remove = (id: number) => setRows((list) => (list.length > 1 ? list.filter((r) => r.id !== id) : list))
  const makeMain = (id: number) => setRows((list) => [...list.filter((r) => r.id === id), ...list.filter((r) => r.id !== id)])
  function add() {
    if (rows.length >= MAX_SUPPORT_NUMBERS) return
    setRows((list) => [...list, { id: nextId.current++, number: "", label: "" }])
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    run(() => updateSupport({ whatsapp: rows.map(({ number, label }) => ({ number, label })), message }), { success: "Save হয়েছে" })
  }

  return { rows, message, setMessage, update, remove, makeMain, add, canAdd: rows.length < MAX_SUPPORT_NUMBERS, pending, submit }
}
