"use client";
import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import styles from "./landing.module.css";

const looks = ["Spotlight", "Karaoke", "Dissolve"] as const;
const words = ["Take", "the", "scenic", "route."];

export function StyleSample() {
  const [look, setLook] = useState<typeof looks[number]>("Spotlight");
  const [word, setWord] = useState(2);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (word === words.length - 1) setPlaying(false);
      else setWord(word + 1);
    }, 560);
    return () => clearTimeout(timer);
  }, [playing, word]);

  return <figure className={styles.sample} aria-label="Interactive caption style preview">
    <div className={styles.frame}>
      <span className={styles.frameLabel}>Caption preview</span>
      <div className={styles.corners} aria-hidden />
      <p data-look={look} className={styles.sampleText}>{words.map((text, i) =>
        <span key={text} data-active={word === i}>{text} </span>)}</p>
      <button type="button" className={styles.play} aria-label={playing ? "Pause caption preview" : "Play caption preview"} onClick={() => {
        if (!playing) setWord(0);
        setPlaying(!playing);
      }}>{playing ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}</button>
    </div>
    <figcaption className={styles.swatches}>
      <span>Try a style</span>
      {looks.map(name => <button key={name} type="button" aria-pressed={look === name} onClick={() => {
        setLook(name); setWord(0); setPlaying(true);
      }}>{name}</button>)}
    </figcaption>
  </figure>;
}
