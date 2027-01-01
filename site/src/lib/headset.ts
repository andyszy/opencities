"use client";
import { type RefObject, useEffect, useState } from "react";
import { headsetReady } from "opencities/engine";

/** Whether a headset can show the city, for the buttons that lead to VR. It is true only where one is connected, or where the browser runs in one. `flying` says whether someone is in the air, and `keys` lists the keys of the pretend headset. */
export function useHeadset(flying: RefObject<boolean>) {
  const [ready, setReady] = useState(false), [keys, setKeys] = useState<string | null>(null);
  useEffect(() => {
    let over = false;
    const look = () => void headsetReady().then((can) => { if (!over) setReady(can); });
    const mode = new URLSearchParams(location.search).get("vr");
    if (process.env.NODE_ENV === "development" && (mode === "emulator" || mode === "pinch")) void import("./vr-emulator").then(({ emulate, KEYS_HELP }) => { if (!over) { emulate(() => flying.current, mode === "pinch"); setKeys(mode === "pinch" ? null : KEYS_HELP); look(); } });
    look();
    navigator.xr?.addEventListener("devicechange", look);
    return () => { over = true; navigator.xr?.removeEventListener("devicechange", look); };
  }, [flying]);
  return { ready, keys };
}
