"use client";

import {useState} from "react"
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  const [busy,wait]=useState(false)
  async function print(){
    wait(true)
    try{
      for(let i=0;i<80&&document.querySelector('[data-preparing-receipt="true"]');i++) await new Promise(done=>setTimeout(done,100))
      if(document.querySelector('[data-preparing-receipt="true"]'))return
      await Promise.allSettled(Array.from(document.querySelectorAll<HTMLImageElement>(".receipt-print img")).map(img=>img.decode()))
      window.print()
    }finally{wait(false)}
  }
  return (
    <Button type="button" disabled={busy} onClick={print} variant="primary">
      <Printer className="h-4 w-4" /> {busy?"Menyiapkan struk…":"Cetak struk"}
    </Button>
  );
}
