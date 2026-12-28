import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { Post } from "../lib/blog";
import { useI18n } from "../lib/i18n";
import "../styles/blog.css";

/** Weblog posts as cards; the whole card opens the post. "feature" makes the first one large, with the rest beside it. */
export function PostCards({ posts, heading: H = "h3", feature = false }: { posts: Post[]; heading?: "h2" | "h3"; feature?: boolean }) {
  const { t, lang } = useI18n();
  const L = lang === "fa" ? "fa" : "en";
  return (
    <ul className={feature ? "posts posts-feature" : "posts"}>
      {posts.map((p, i) => (
        <li key={p.slug} className="post-card">
          <img src={p.image} alt="" loading="lazy" decoding="async" />
          <div>
            <H><Link to={`/blog/${p.slug}`} onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}>{p.title[L]}</Link></H>
            <p>{p.excerpt[L]}</p>
            <small>{t("blog.minutes", { n: p.minutes })}</small>
            {feature && i === 0 && <span className="btn post-read" aria-hidden="true">{t("blog.read")}<ArrowRight className="flip" /></span>}
          </div>
        </li>
      ))}
    </ul>
  );
}
