/**
 * Smoothie design system entry: the reusable, presentational building blocks of the Smoothie app,
 * exported for Claude Design (via /design-sync). The app itself does not import this file.
 * Wrap anything you render in <SmoothieProvider> (theme, language, toasts and routing context).
 */
import "@fontsource/young-serif/latin-400.css";
import "@fontsource-variable/onest/wght.css";
import "@fontsource-variable/baloo-bhaijaan-2/wght.css";
import "@fontsource-variable/estedad/wght.css";
import "../styles/tokens.css";
import "../styles/base.css";
import "../styles/components.css";
import "../styles/app.css";
import "../styles/auth.css";
import "../styles/landing.css";

export { SmoothieProvider } from "./SmoothieProvider";
export { Logo, Field, PasswordInput, Meter, Skeleton, EmptyState, PartTag, ThemeToggle, LangToggle } from "../components/ui";
export { Loader } from "../components/Loader";
export { Illo, ClusterBadge } from "../components/Illustrations";
// "Cover" is a reserved folder name in the Design System artifact, so the cover art ships as CoverArt.
export { Cover as CoverArt } from "../components/Illustrations";
export { LevelMeter } from "../components/LevelMeter";
export { Stars, Avatar, ReviewCard } from "../components/Reviews";
export { HighlightedText, HighlightSummary } from "../components/Highlighter";
export { BandPath } from "../components/BandPath";
export { GoalCard } from "../components/GoalCard";
export { LiquidMetalButton } from "../components/LiquidMetalButton";
export { HeroTitle } from "../components/HeroTitle";
