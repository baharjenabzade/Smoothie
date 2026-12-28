import { Link, useParams } from "react-router-dom";
import { Band } from "../components/Band";
import { PostCards } from "../components/PostCards";
import { SiteFooter } from "../components/SiteFooter";
import { SiteNav } from "../components/SiteNav";
import { POSTS, type Post } from "../lib/blog";
import { TEXT } from "../lib/blogText";
import { useDocumentTitle } from "../lib/hooks";
import { useI18n } from "../lib/i18n";
import "../styles/landing.css";
import NotFound from "./NotFound";

/** /blog lists the posts, /blog/:slug shows one. */
export default function Blog() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const L = lang === "fa" ? "fa" : "en";
  const post = POSTS.find((p) => p.slug === slug);
  useDocumentTitle(post ? post.title[L] : t("blog.title"));
  if (slug && !post) return <NotFound />;

  const meta = (p: Post) => (
    <p className="post-meta">
      <time dateTime={p.date}>{new Date(p.date).toLocaleDateString(L === "fa" ? "fa-IR" : "en-GB", { day: "numeric", month: "long", year: "numeric" })}</time>
      {" · "}{t("blog.minutes", { n: p.minutes })}
    </p>
  );
  const [lead, ...parts] = post ? TEXT[post.slug][L] : [];

  return (
    <div className="landing">
      <a className="skip-link" href="#main">{t("nav.skip")}</a>
      <SiteNav />
      {post ? (
        <main id="main">
          <header className={`post-top ${post.ground ? "has-ground" : ""}`} style={{ background: post.bg }}>
            <img src={post.image} alt="" fetchPriority="high" />
            <div className="wrap"><div>
              <h1>{post.title[L]}</h1>
              <p>{post.excerpt[L]}</p>
              {meta(post)}
            </div></div>
          </header>
          <Band tone="plain">
            <div className="wrap post-body">
              <nav className="post-toc" aria-labelledby="toc-h">
                <h2 id="toc-h">{t("blog.toc")}</h2>
                <ol>{parts.map(([h], i) => <li key={h}><a href={`#part-${i + 1}`}>{h}</a></li>)}</ol>
              </nav>
              <article className="post">
                {lead[1].map((p) => <p key={p} className="post-lead">{p}</p>)}
                {parts.map(([h, paragraphs], i) => (
                  <section key={h} id={`part-${i + 1}`}>
                    <h2>{h}</h2>
                    {paragraphs.map((p) => <p key={p} className={/^(تمرین|Try this):/.test(p) ? "post-try" : undefined}>{p}</p>)}
                  </section>
                ))}
              </article>
            </div>
            <section className="wrap post-more">
              <div className="blog-top"><h2>{t("blog.more")}</h2><Link className="btn btn-secondary" to="/blog">{t("blog.all")}</Link></div>
              <PostCards posts={POSTS.filter((p) => p !== post).slice(0, 3)} />
            </section>
          </Band>
        </main>
      ) : (
        <main id="main" className="wrap blog">
          <header className="blog-head"><h1>{t("blog.title")}</h1><p>{t("blog.sub")}</p></header>
          <PostCards posts={POSTS} heading="h2" />
        </main>
      )}
      <SiteFooter />
    </div>
  );
}
