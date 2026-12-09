'use client';
import { useActionState, useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import { togglePostLike, toggleCommentLike, saveReview, addComment, editComment } from '@/app/actions/news';

export function Heart({ filled, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.1 0 3.6 1.2 5.3 3.2 1.7-2 3.2-3.2 5.3-3.2 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

export function Stars({ value = 0, size = 16 }) {
  return (
    <span className="stars" aria-label={`${value} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((n) => (
        <svg key={n} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
          className={n <= Math.round(value) ? 'on' : ''}>
          <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z" />
        </svg>
      ))}
    </span>
  );
}

/** Like button for a post or a comment; updates instantly and settles on the server's count. */
export function LikeButton({ id, kind = 'post', liked, likes, disabled }) {
  const [state, setState] = useState({ liked, likes });
  const [optimistic, flip] = useOptimistic(state, (s) => ({ liked: !s.liked, likes: s.likes + (s.liked ? -1 : 1) }));
  const [, start] = useTransition();
  const [error, setError] = useState('');
  useEffect(() => setState({ liked, likes }), [liked, likes]);

  function click() {
    setError('');
    start(async () => {
      flip();
      const res = await (kind === 'post' ? togglePostLike(id) : toggleCommentLike(id));
      if (res?.error) setError(res.error);
      else setState({ liked: res.liked, likes: res.likes });
    });
  }
  const label = kind === 'post' ? (optimistic.liked ? 'Liked' : 'Like') : '';
  return (
    <>
      <button type="button" onClick={click} disabled={disabled}
        className={`like-btn ${kind === "post" ? "" : "mini"} ${optimistic.liked ? 'on' : ''}`}
        aria-pressed={optimistic.liked} aria-label={optimistic.liked ? 'Unlike' : 'Like'}>
        <Heart filled={optimistic.liked} size={kind === 'post' ? 18 : 14} />
        {label && <span>{label}</span>}
        {optimistic.likes > 0 && <span className="count">{optimistic.likes}</span>}
      </button>
      {error && <span className="small" style={{ color: 'var(--red)', marginLeft: 6 }}>{error}</span>}
    </>
  );
}

/** Star picker + optional written review. One per member; submitting again updates it. */
export function ReviewForm({ postId, mine }) {
  const [state, action, pending] = useActionState(saveReview, null);
  const [open, setOpen] = useState(!mine);
  const [rating, setRating] = useState(mine?.rating || 0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState(mine?.body || '');
  const words = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

  useEffect(() => {
    if (state?.ok) setOpen(false);
  }, [state]);
  useEffect(() => {
    setRating(mine?.rating || 0);
    setBody(mine?.body || '');
  }, [mine?.rating, mine?.body]);

  const [, start] = useTransition();
  function submit(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(() => action(fd));
  }

  if (!open) {
    return (
      <div className="my-review">
        {state?.ok && <div className="alert ok">{state.created ? 'Thanks — your rating has been posted.' : 'Your review has been updated.'}</div>}
        <div className="small">
          <b>Your rating:</b> <Stars value={mine?.rating || rating} />{' '}
          <button type="button" className="link-btn plain" onClick={() => setOpen(true)}>Change</button>
        </div>
      </div>
    );
  }
  const shown = hover || rating;
  return (
    <form onSubmit={submit} className="review-form">
      {state?.error && <div className="alert error">{state.error}</div>}
      <input type="hidden" name="post_id" value={postId} />
      <input type="hidden" name="rating" value={rating || ''} />
      <div className="star-picker" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
            className={n <= shown ? 'on' : ''} onMouseEnter={() => setHover(n)} onClick={() => setRating(n)}>
            <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z" />
            </svg>
          </button>
        ))}
        <span className="small muted" style={{ marginLeft: 8 }}>{shown ? words[shown] : 'Tap to rate'}</span>
      </div>
      <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={1500}
        placeholder="Write a short review (optional) — what was helpful, what could be better?" />
      <div className="row-actions" style={{ marginTop: 8 }}>
        <button className="btn sm" disabled={pending}>{pending ? 'Saving…' : mine ? 'Update review' : 'Post rating'}</button>
        {mine && <button type="button" className="btn secondary sm" onClick={() => setOpen(false)}>Cancel</button>}
      </div>
    </form>
  );
}

/** New comment, or a reply when parentId is set. */
export function CommentForm({ postId, parentId, replyTo, onDone }) {
  const [state, action, pending] = useActionState(addComment, null);
  const ref = useRef(null);
  const [text, setText] = useState('');
  const [, start] = useTransition();
  useEffect(() => {
    if (state?.ok) {
      setText('');
      onDone?.();
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(() => action(fd));
  }
  return (
    <form onSubmit={submit} ref={ref} className={parentId ? 'reply-form' : ''} style={parentId ? null : { marginTop: 14 }}>
      {state?.error && <div className="alert error">{state.error}</div>}
      <input type="hidden" name="post_id" value={postId} />
      {parentId && <input type="hidden" name="parent_id" value={parentId} />}
      <textarea name="body" value={text} onChange={(e) => setText(e.target.value)} required maxLength={2000}
        autoFocus={!!parentId} placeholder={parentId ? `Reply to ${replyTo}…` : 'Write a comment…'} />
      <div className="row-actions" style={{ marginTop: 8 }}>
        <button className="btn sm" disabled={pending}>{pending ? 'Posting…' : parentId ? 'Post reply' : 'Post comment'}</button>
        {parentId && <button type="button" className="btn secondary sm" onClick={onDone}>Cancel</button>}
      </div>
    </form>
  );
}

/** Reply / Edit controls under a comment. The comment text itself is rendered by the server page. */
export function CommentTools({ comment, postId, canReply, canEdit, children }) {
  const [mode, setMode] = useState(null); // 'reply' | 'edit' | null
  const [state, action, pending] = useActionState(editComment, null);
  const [text, setText] = useState(comment.body);
  const [, start] = useTransition();
  useEffect(() => {
    if (state?.ok) setMode(null);
  }, [state]);

  return (
    <>
      {mode === 'edit' ? (
        <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(() => action(fd)); }}>
          {state?.error && <div className="alert error">{state.error}</div>}
          <input type="hidden" name="id" value={comment.id} />
          <textarea name="body" value={text} onChange={(e) => setText(e.target.value)} required maxLength={2000} autoFocus />
          <div className="row-actions" style={{ marginTop: 6 }}>
            <button className="btn sm" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
            <button type="button" className="btn secondary sm" onClick={() => { setText(comment.body); setMode(null); }}>Cancel</button>
          </div>
        </form>
      ) : children}
      {mode !== 'edit' && (
        <div className="comment-actions">
          <LikeButton id={comment.id} kind="comment" liked={comment.liked} likes={comment.likes} />
          {canReply && <button type="button" className="link-btn plain" onClick={() => setMode(mode === 'reply' ? null : 'reply')}>Reply</button>}
          {canEdit && <button type="button" className="link-btn plain" onClick={() => setMode('edit')}>Edit</button>}
        </div>
      )}
      {mode === 'reply' && (
        <CommentForm postId={postId} parentId={comment.id} replyTo={comment.full_name.split(' ')[0]} onDone={() => setMode(null)} />
      )}
    </>
  );
}
