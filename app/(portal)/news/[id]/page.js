import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser, isPublisher, ROLE_LABELS } from '@/lib/auth';
import { getPost, getComments, getFeedback, getReviews, markRead } from '@/lib/news';
import { fmtDate } from '@/lib/format';
import PostBody from '@/app/components/PostBody';
import { LikeButton, ReviewForm, CommentForm, CommentTools, Stars } from './Feedback';
import { deleteComment, deleteReview } from '@/app/actions/news';

function Who({ name, role, at, edited }) {
  return (
    <>
      <b>{name}</b>
      {role !== 'member' && <span className="muted"> · {ROLE_LABELS[role]}</span>}
      <span className="muted"> · {fmtDate(at)}{edited ? ' · edited' : ''}</span>
    </>
  );
}

function DeleteBtn({ action, id, label = 'Delete' }) {
  return (
    <form action={action} className="inline-form">
      <input type="hidden" name="id" value={id} />
      <button className="link-btn">{label}</button>
    </form>
  );
}

export default async function PostPage({ params, searchParams }) {
  const user = await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  const post = Number.isInteger(id) ? await getPost(id) : null;
  const canManage = isPublisher(user);
  if (!post || (post.status !== 'published' && !canManage)) notFound();
  const live = post.status === 'published';
  if (live) await markRead(post.id, user.id);

  const [comments, fb, reviews] = live
    ? await Promise.all([getComments(post.id, user.id), getFeedback(post.id, user.id), getReviews(post.id)])
    : [[], null, []];
  const top = comments.filter((c) => !c.parent_id);
  const replies = (cid) => comments.filter((c) => c.parent_id === cid);
  const r = fb?.rating;
  const showAllReviews = sp?.reviews === 'all';
  const written = reviews.filter((x) => x.body);
  const visibleReviews = showAllReviews ? reviews : written.slice(0, 5);

  const renderComment = (c, isReply) => (
    <div key={c.id} className={`comment ${isReply ? 'reply' : ''}`} id={`c${c.id}`}>
      <div className="small">
        <Who name={c.full_name} role={c.role} at={c.created_at} edited={c.edited_at} />
        {(c.user_id === user.id || canManage) && <DeleteBtn action={deleteComment} id={c.id} />}
      </div>
      <CommentTools comment={c} postId={post.id} canReply={post.allow_comments} canEdit={c.user_id === user.id}>
        <PostBody text={c.body} />
      </CommentTools>
      {!isReply && replies(c.id).length > 0 && (
        <div className="replies">{replies(c.id).map((rc) => renderComment(rc, true))}</div>
      )}
    </div>
  );

  return (
    <div style={{ maxWidth: 760 }}>
      <div className="small" style={{ marginBottom: 10 }}><Link href="/news">← Announcements &amp; News</Link></div>
      {!live && <div className="alert info">Draft — only the executives who publish can see this.</div>}
      <article className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {post.cover_path && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/files/${post.cover_path}`} alt="" style={{ width: '100%', maxHeight: 380, objectFit: 'cover', display: 'block' }} />
        )}
        <div style={{ padding: '20px 24px' }}>
          <div className="post-meta">
            <span className={`badge ${post.kind === 'announcement' ? 'b-announce' : 'b-news'}`}>
              {post.kind === 'announcement' ? 'Announcement' : 'News'}
            </span>
            {post.priority === 'urgent' && <span className="badge b-owing">Urgent</span>}
          </div>
          <h1 style={{ margin: '6px 0' }}>{post.title}</h1>
          <div className="small muted" style={{ marginBottom: 16 }}>
            By {post.author} · {fmtDate(post.published_at || post.created_at)}
            {post.updated_at && post.published_at && new Date(post.updated_at) - new Date(post.published_at) > 60000 && ` · edited ${fmtDate(post.updated_at)}`}
          </div>
          <PostBody text={post.body} />

          {live && (
            <div className="reaction-bar">
              <LikeButton id={post.id} kind="post" liked={fb.liked} likes={fb.likes} />
              {fb.likes > 0 && (
                <span className="small muted">
                  {fb.liked ? 'You' : fb.likers[0]}
                  {(() => {
                    const others = fb.likes - 1;
                    return others > 0 ? ` and ${others} other${others === 1 ? '' : 's'} liked this` : ' liked this';
                  })()}
                </span>
              )}
              <span className="spacer" />
              {r.n > 0 && (
                <a href="#reviews" className="small rating-chip"><Stars value={r.avg} size={14} /> {r.avg.toFixed(1)} ({r.n})</a>
              )}
              <a href="#comments" className="small muted">{comments.length} comment{comments.length === 1 ? '' : 's'}</a>
            </div>
          )}

          {canManage && (
            <div className="row-actions" style={{ marginTop: 18 }}>
              <Link className="btn secondary sm" href={`/news/${post.id}/edit`}>Edit</Link>
              <Link className="btn secondary sm" href="/news/manage">Manage posts</Link>
            </div>
          )}
        </div>
      </article>

      {live && (post.allow_reviews || r.n > 0) && (
        <div className="card" id="reviews">
          <h2>Ratings &amp; reviews</h2>
          {r.n > 0 ? (
            <div className="rating-summary">
              <div className="rating-big">
                <div className="num">{r.avg.toFixed(1)}</div>
                <Stars value={r.avg} />
                <div className="small muted">{r.n} rating{r.n === 1 ? '' : 's'}</div>
              </div>
              <div className="rating-bars">
                {[5, 4, 3, 2, 1].map((s) => (
                  <div key={s} className="bar-row small">
                    <span>{s}★</span>
                    <span className="bar"><span style={{ width: `${(r[`s${s}`] / r.n) * 100}%` }} /></span>
                    <span className="muted">{r[`s${s}`]}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="muted small">No ratings yet — be the first to rate this {post.kind === 'announcement' ? 'announcement' : 'story'}.</p>
          )}

          {post.allow_reviews ? (
            <ReviewForm postId={post.id} mine={fb.myReview} />
          ) : (
            <p className="muted small">Ratings are closed on this post.</p>
          )}

          {visibleReviews.length > 0 && (
            <div style={{ marginTop: 12 }}>
              {visibleReviews.map((rv) => (
                <div key={rv.id} className="comment review">
                  <div className="small">
                    <Stars value={rv.rating} size={13} />{' '}
                    <Who name={rv.user_id === user.id ? `${rv.full_name} (you)` : rv.full_name} role={rv.role} at={rv.updated_at} />
                    {(rv.user_id === user.id || canManage) && (
                      <DeleteBtn action={deleteReview} id={rv.id} label={rv.user_id === user.id ? 'Remove' : 'Delete'} />
                    )}
                  </div>
                  {rv.body && <PostBody text={rv.body} />}
                </div>
              ))}
            </div>
          )}
          {!showAllReviews && reviews.length > visibleReviews.length && (
            <Link href={`/news/${post.id}?reviews=all#reviews`} className="small">See all {reviews.length} rating{reviews.length === 1 ? "" : "s"}</Link>
          )}
        </div>
      )}

      {live && (
        <div className="card" id="comments">
          <h2>Comments ({comments.length})</h2>
          {top.length === 0 && <p className="muted small">No comments yet.</p>}
          {top.map((c) => renderComment(c, false))}
          {post.allow_comments ? <CommentForm postId={post.id} /> : <p className="muted small">Comments are closed on this post.</p>}
        </div>
      )}
    </div>
  );
}
