"use client"
import { useEffect } from "react"
import { segnaLetta } from "./azioni"

// Parte solo quando la pagina si apre davvero, non quando il browser la precarica
export function Letta({ id }: { id: number }) {
  useEffect(() => { segnaLetta(id).catch(() => {}) }, [id])
  return null
}
