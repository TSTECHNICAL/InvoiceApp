"use client";

import { useEffect, useState } from "react";
import { Puck } from "@measured/puck";
import "@measured/puck/puck.css";
import { puckConfig } from "@/puck.config";

const STORAGE_KEY = "pti_puck_layout";

const INITIAL_DATA = {
  content: [],
  root: { props: {} },
};

export default function EditorPage() {
  const [data, setData] = useState(INITIAL_DATA);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setData(JSON.parse(saved));
    } catch {}
    setReady(true);
  }, []);

  const handlePublish = (newData) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newData));
      alert("Layout saved!");
    } catch {
      alert("Could not save layout.");
    }
  };

  if (!ready) return null;

  return <Puck config={puckConfig} data={data} onPublish={handlePublish} />;
}