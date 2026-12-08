import { ArrowRight, AudioLines, Captions, Download } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { StyleSample } from "@/components/landing/style-sample";
import styles from "@/components/landing/landing.module.css";
import { LIMITS } from "@/lib/types";

export default function Home() {
  return <div className={styles.landing}>
    <header className={styles.header}>
      <Logo />
      <nav aria-label="Main navigation">
        <a href="#how-it-works">How it works</a>
        <Link href="/studio">Open studio <ArrowRight size={16} /></Link>
      </nav>
    </header>
    <main className={styles.content}>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.intro}>
          <p className={styles.eyebrow}><AudioLines size={18} /> Free caption studio</p>
          <h1 id="hero-title">Caption<br />your <em>videos.</em></h1>
          <p className={styles.description}>Turn English speech into timed captions. Edit the words, find your style, and export a video ready to share.</p>
          <Link href="/studio" className={styles.cta}>Caption a video <ArrowRight size={19} /></Link>
          <p className={styles.terms}>Free to use. No sign-up required.</p>
        </div>
        <StyleSample />
      </section>
      <section id="how-it-works" className={styles.how}>
        <h2>How it works</h2>
        <div className={styles.steps}>
          <article><AudioLines /><h3>Start with the audio</h3><p>Upload a clip up to {LIMITS.maxDurationSec} seconds long. Generate captions from the speech or bring your own script.</p></article>
          <article><Captions /><h3>Make each word fit</h3><p>Correct a name, adjust the timing, or give a word its own color. Preview each change on your clip.</p></article>
          <article><Download /><h3>Export your clip</h3><p>Download an MP4 with captions built in, or save a subtitle file to use in another editor.</p></article>
        </div>
      </section>
    </main>
  </div>;
}
