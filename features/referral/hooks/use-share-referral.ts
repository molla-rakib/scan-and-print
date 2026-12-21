"use client"

import { toast } from "sonner"
import { formatTaka } from "@/lib/constants"

/** Copying and sharing the shop's referral code and invite link. */
export function useShareReferral({ code, url, welcome }: { code: string; url: string; welcome: number }) {
  const text = [
    "আমার দোকানে এখন মুদ্রণ দিয়ে প্রিন্ট হয়: গ্রাহক QR স্ক্যান করে ফাইল পাঠায়, প্রিন্ট নিজে থেকেই বের হয়।",
    welcome > 0
      ? `আমার কোড ${code} দিয়ে দোকান খুললে আপনি ${formatTaka(welcome)} বোনাস ছাড় পাবেন।`
      : `আমার কোড ${code} দিয়ে দোকান খুলুন।`,
  ].join("\n")

  async function copy(value: string, message: string) {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(message)
    } catch {
      toast.error("কপি করা যায়নি")
    }
  }

  const copyLink = () => copy(url, "লিংক কপি হয়েছে")

  async function share() {
    // Phones open their share menu (Messenger, SMS …); elsewhere copy the link.
    if (typeof navigator.share !== "function") return copyLink()
    try {
      await navigator.share({ title: "মুদ্রণ", text, url })
    } catch {
      // The owner closed the share menu.
    }
  }

  return {
    copyCode: () => copy(code, "কোড কপি হয়েছে"),
    copyLink,
    share,
    whatsAppUrl: `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`,
  }
}
