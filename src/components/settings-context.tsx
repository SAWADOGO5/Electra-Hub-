"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { setSounds, soundsOn } from "@/lib/sounds";

const DataSaver = createContext(false);
/** Vrai : les photos des publications attendent un appui avant de se charger. */
export const useDataSaver = () => useContext(DataSaver);

/** Applique sur cet appareil les réglages enregistrés dans la base. */
export function SettingsProvider({ dataSaver, sounds, children }: { dataSaver: boolean; sounds: boolean; children: ReactNode }) {
  useEffect(() => {
    if (soundsOn() !== sounds) setSounds(sounds);
  }, [sounds]);
  return <DataSaver value={dataSaver}>{children}</DataSaver>;
}
