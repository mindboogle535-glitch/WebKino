import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LogIn, MessageSquare, Star, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ApiError, apiRequest } from '../lib/api';
import type { Language, PublicServiceRating, RatingsPublicResponse, RatingsSummary } from '../types';

const EMPTY_SUMMARY: RatingsSummary = {
  average: 0,
  total: 0,
  distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
};

const STAR_VALUES = [1, 2, 3, 4, 5] as const;
const MIN_REVIEW_CHARS = 10;
const MAX_REVIEW_CHARS = 500;

function formatReviewDate(raw: string, lang: Language): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
  }).format(date);
}

function getRatingLabel(stars: number, lang: Language): string {
  if (lang === 'bn') {
    switch (stars) {
      case 5:
        return 'অসাধারণ';
      case 4:
        return 'খুব ভালো';
      case 3:
        return 'ভালো';
      case 2:
        return 'মোটামুটি';
      case 1:
        return 'উন্নতি প্রয়োজন';
      default:
        return 'স্টার নির্বাচন করুন';
    }
  }
  switch (stars) {
    case 5:
      return 'Excellent';
    case 4:
      return 'Very Good';
    case 3:
      return 'Good';
    case 2:
      return 'Fair';
    case 1:
      return 'Needs Improvement';
    default:
      return 'Select a rating';
  }
}

function StarDisplay({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const cls = size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
  const rounded = Math.round(rating);
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {STAR_VALUES.map((star) => (
        <Star
          key={star}
          className={`${cls} ${
            star <= rounded
              ? 'fill-[#F25C05] text-[#F25C05]'
              : 'fill-transparent text-[#231F6B]/20 dark:text-indigo-200/25'
          }`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export function ServiceRatingsSection() {
  const { lang, user, authLoading } = useApp();
  const [summary, setSummary] = useState<RatingsSummary>(EMPTY_SUMMARY);
  const [ratings, setRatings] = useState<PublicServiceRating[]>([]);
  const [myRating, setMyRating] = useState<PublicServiceRating | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedStars, setSelectedStars] = useState(0);
  const [hoverStars, setHoverStars] = useState(0);
  const [reviewerName, setReviewerName] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formNotice, setFormNotice] = useState('');
  const [showAll, setShowAll] = useState(false);

  const applyResponse = useCallback((data: RatingsPublicResponse) => {
    setSummary(data.summary || EMPTY_SUMMARY);
    setRatings(data.ratings || []);
    setMyRating(data.myRating || null);
    if (data.myRating) {
      setSelectedStars(data.myRating.rating);
      setReviewerName(data.myRating.user_name || '');
      setComment(data.myRating.comment || '');
    } else {
      setSelectedStars(0);
      setReviewerName('');
      setComment('');
    }
  }, []);

  const fetchRatings = useCallback(async () => {
    setLoadError('');
    try {
      const data = await apiRequest<RatingsPublicResponse>('/api/ratings');
      applyResponse(data);
    } catch {
      setLoadError(
        lang === 'bn'
          ? 'রেটিংগুলো এখন লোড করা যায়নি।'
          : 'Could not load ratings right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [applyResponse, lang]);

  useEffect(() => {
    if (!authLoading) {
      void fetchRatings();
    }
  }, [authLoading, user?.id, fetchRatings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormNotice('');

    if (!user) {
      setFormError(
        lang === 'bn'
          ? 'রেটিং দিতে আগে লগইন করুন।'
          : 'Please sign in first to submit a rating.'
      );
      return;
    }

    if (selectedStars < 1 || selectedStars > 5) {
      setFormError(
        lang === 'bn'
          ? 'অনুগ্রহ করে ১ থেকে ৫ স্টারের মধ্যে একটি রেটিং নির্বাচন করুন।'
          : 'Please select a star rating from 1 to 5.'
      );
      return;
    }

    const cleanName = reviewerName.replace(/\s+/g, ' ').trim();
    if (cleanName.length < 2) {
      setFormError(
        lang === 'bn'
          ? 'অনুগ্রহ করে আপনার নাম লিখুন (কমপক্ষে ২ অক্ষর)।'
          : 'Please enter your name (at least 2 characters).'
      );
      return;
    }

    if (!comment.trim() || comment.length < MIN_REVIEW_CHARS) {
      setFormError(
        lang === 'bn'
          ? `অনুগ্রহ করে কমপক্ষে ${MIN_REVIEW_CHARS} অক্ষরের (স্পেসসহ) একটি রিভিউ লিখুন।`
          : `Please write a review of at least ${MIN_REVIEW_CHARS} characters (including spaces).`
      );
      return;
    }
    if (comment.length > MAX_REVIEW_CHARS) {
      setFormError(
        lang === 'bn'
          ? `রিভিউ সর্বোচ্চ ${MAX_REVIEW_CHARS} অক্ষরের (স্পেসসহ) মধ্যে হতে হবে।`
          : `Review comment must be ${MAX_REVIEW_CHARS} characters or less (including spaces).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<RatingsPublicResponse & { updated?: boolean }>(
        '/api/ratings',
        {
          method: 'POST',
          body: JSON.stringify({
            userName: cleanName,
            rating: selectedStars,
            comment,
          }),
        }
      );
      applyResponse(data);
      setFormNotice(
        data.updated
          ? lang === 'bn'
            ? 'আপনার রেটিং আপডেট করা হয়েছে। ধন্যবাদ!'
            : 'Your rating has been updated. Thank you!'
          : lang === 'bn'
            ? 'আপনার মূল্যবান রেটিংয়ের জন্য ধন্যবাদ!'
            : 'Thank you for rating our service!'
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setFormError(
          lang === 'bn'
            ? 'রেটিং দিতে অনুগ্রহ করে আবার সাইন ইন করুন।'
            : 'Please sign in again to submit your rating.'
        );
      } else {
        setFormError(
          err instanceof Error
            ? err.message
            : lang === 'bn'
              ? 'রেটিং সেভ করা যায়নি।'
              : 'Could not save your rating.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteOwn = async () => {
    if (!myRating || deleting) return;
    setFormError('');
    setFormNotice('');
    setDeleting(true);
    try {
      const data = await apiRequest<RatingsPublicResponse>('/api/ratings/me', {
        method: 'DELETE',
      });
      applyResponse(data);
      setFormNotice(
        lang === 'bn' ? 'আপনার রেটিং মুছে ফেলা হয়েছে।' : 'Your rating has been removed.'
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রেটিং মুছে ফেলা যায়নি।'
            : 'Could not delete your rating.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const visibleRatings = showAll ? ratings : ratings.slice(0, 6);
  const displayStars = hoverStars || selectedStars;
  const isSubAdmin = user?.role === 'sub_admin';

  return (
    <section
      id="reviews"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-24 border-t border-[#231F6B]/12 dark:border-[#2E2A64]"
    >
      <div className="max-w-2xl mb-10">
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#231F6B] dark:text-white">
          {lang === 'bn' ? 'কাস্টমার রেটিং ও রিভিউ' : 'Customer Ratings & Reviews'}
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left column: Overall score + Submit form */}
        <div className="lg:col-span-5 space-y-6">
          {/* Summary card */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E]">
            <div className="flex items-center gap-5">
              <div>
                <p className="text-4xl font-bold font-mono tabular-nums text-[#231F6B] dark:text-white leading-none">
                  {summary.total > 0 ? summary.average.toFixed(1) : '0.0'}
                </p>
                <p className="mt-1.5 text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
                  {lang === 'bn' ? '৫ এর মধ্যে' : 'out of 5.0'}
                </p>
              </div>
              <div className="pl-5 border-l border-[#231F6B]/12 dark:border-[#2E2A64]">
                <StarDisplay rating={summary.average} size="md" />
                <p className="mt-1.5 text-sm font-medium text-[#231F6B]/80 dark:text-indigo-100/85 tabular-nums">
                  {lang === 'bn'
                    ? `মোট ${summary.total}টি রেটিং`
                    : `${summary.total} ${summary.total === 1 ? 'review' : 'reviews'}`}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-2">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = summary.distribution[String(star) as '1' | '2' | '3' | '4' | '5'] || 0;
                const pct = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-3 text-xs">
                    <span className="w-7 font-mono tabular-nums text-[#231F6B]/80 dark:text-indigo-100/80 flex items-center gap-0.5 shrink-0">
                      {star}
                      <Star className="w-3 h-3 fill-[#F25C05] text-[#F25C05]" aria-hidden="true" />
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-[#231F6B]/8 dark:bg-[#0E0D26] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F25C05] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-mono tabular-nums text-[#231F6B]/60 dark:text-indigo-200/65 shrink-0">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Submit / Login prompt card */}
          <div className="p-6 rounded-xl bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E]">
            <h3 className="text-base font-bold text-[#231F6B] dark:text-white">
              {myRating
                ? lang === 'bn'
                  ? 'আপনার রেটিং আপডেট করুন'
                  : 'Update Your Rating'
                : lang === 'bn'
                  ? 'আমাদের সার্ভিসকে রেটিং দিন'
                  : 'Rate Our Service'}
            </h3>

            {authLoading ? (
              <div className="mt-4 h-24 rounded-lg bg-[#231F6B]/8 dark:bg-white/5 animate-pulse" />
            ) : !user ? (
              <div className="mt-4 space-y-4">
                <div className="inline-flex items-center gap-1 opacity-55">
                  {STAR_VALUES.map((star) => (
                    <Star
                      key={star}
                      className="w-7 h-7 text-[#231F6B]/30 dark:text-indigo-200/35"
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <p className="text-sm text-[#231F6B]/75 dark:text-indigo-100/75 leading-relaxed">
                  {lang === 'bn'
                    ? 'রেটিং দিতে হলে আপনাকে লগইন করতে হবে।'
                    : 'Please sign in to submit a rating.'}
                </p>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  {lang === 'bn' ? 'রেটিং দিতে সাইন ইন করুন' : 'Sign In to Rate'}
                </Link>
              </div>
            ) : isSubAdmin ? (
              <p className="mt-3 text-sm text-[#231F6B]/70 dark:text-indigo-100/75 leading-relaxed">
                {lang === 'bn'
                  ? 'সাব-অ্যাডমিন অ্যাকাউন্ট থেকে পাবলিক রেটিং দেওয়া যাবে না। রেটিং পরিচালনা করতে অ্যাডমিন প্যানেলে যান।'
                  : 'Sub-admin accounts cannot submit public ratings. Use the Admin Console to review or remove ratings.'}
              </p>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div>
                  <p className="text-xs font-medium text-[#231F6B]/70 dark:text-indigo-200/75 mb-2">
                    {lang === 'bn' ? 'আপনি কত স্টার দেবেন?' : 'Select your rating'}
                  </p>
                  <div
                    className="flex items-center gap-1.5"
                    onMouseLeave={() => setHoverStars(0)}
                  >
                    {STAR_VALUES.map((star) => {
                      const active = star <= displayStars;
                      return (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setHoverStars(star)}
                          onFocus={() => setHoverStars(star)}
                          onBlur={() => setHoverStars(0)}
                          onClick={() => {
                            setSelectedStars(star);
                            setFormError('');
                          }}
                          aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                          aria-pressed={selectedStars === star}
                          className="p-1 rounded-md hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-[#F25C05] cursor-pointer"
                        >
                          <Star
                            className={`w-7 h-7 transition-colors ${
                              active
                                ? 'fill-[#F25C05] text-[#F25C05]'
                                : 'fill-transparent text-[#231F6B]/25 dark:text-indigo-200/30'
                            }`}
                          />
                        </button>
                      );
                    })}
                    <span className="ml-2 text-xs font-semibold text-[#D94E00] dark:text-[#FF8A4C]">
                      {getRatingLabel(displayStars, lang)}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="service-rating-name"
                    className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5"
                  >
                    {lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
                  </label>
                  <input
                    id="service-rating-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    autoComplete="off"
                    value={reviewerName}
                    onChange={(e) => {
                      setReviewerName(e.target.value);
                      if (formError && e.target.value.trim().length >= 2) {
                        setFormError('');
                      }
                    }}
                    placeholder={lang === 'bn' ? 'আপনার নাম লিখুন...' : 'Enter your name...'}
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white placeholder:text-[#231F6B]/40 dark:placeholder:text-indigo-200/35 focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="service-rating-comment"
                      className="text-xs font-medium text-[#231F6B] dark:text-indigo-100"
                    >
                      {lang === 'bn'
                        ? `আপনার মতামত (${MIN_REVIEW_CHARS}–${MAX_REVIEW_CHARS} অক্ষর)`
                        : `Your Review (${MIN_REVIEW_CHARS}–${MAX_REVIEW_CHARS} characters)`}
                    </label>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        comment.length > 0 && comment.length < MIN_REVIEW_CHARS
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-[#231F6B]/50 dark:text-indigo-200/55'
                      }`}
                    >
                      {comment.length}/{MAX_REVIEW_CHARS}
                    </span>
                  </div>
                  <textarea
                    id="service-rating-comment"
                    rows={3}
                    required
                    minLength={MIN_REVIEW_CHARS}
                    maxLength={MAX_REVIEW_CHARS}
                    value={comment}
                    onChange={(e) => {
                      setComment(e.target.value);
                      if (formError && e.target.value.trim() && e.target.value.length >= MIN_REVIEW_CHARS) {
                        setFormError('');
                      }
                    }}
                    placeholder={
                      lang === 'bn'
                        ? 'আমাদের সার্ভিস সম্পর্কে আপনার অভিজ্ঞতা লিখুন (কমপক্ষে ১০ অক্ষর)...'
                        : 'Share your experience with our service (at least 10 characters)...'
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white placeholder:text-[#231F6B]/40 dark:placeholder:text-indigo-200/35 focus:outline-none focus:ring-2 focus:ring-[#F25C05] resize-none"
                  />
                </div>

                {formError && (
                  <p className="text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-md px-3 py-2">
                    {formError}
                  </p>
                )}
                {formNotice && (
                  <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-md px-3 py-2">
                    {formNotice}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={submitting || deleting}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting
                      ? lang === 'bn'
                        ? 'জমা হচ্ছে...'
                        : 'Saving...'
                      : myRating
                        ? lang === 'bn'
                          ? 'রেটিং আপডেট করুন'
                          : 'Update Rating'
                        : lang === 'bn'
                          ? 'রেটিং জমা দিন'
                          : 'Submit Rating'}
                  </button>

                  {myRating && (
                    <button
                      type="button"
                      disabled={submitting || deleting}
                      onClick={() => void handleDeleteOwn()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {deleting
                        ? lang === 'bn'
                          ? 'মুছে ফেলা হচ্ছে...'
                          : 'Removing...'
                        : lang === 'bn'
                          ? 'মুছে ফেলুন'
                          : 'Delete'}
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Right column: Recent reviews */}
        <div className="lg:col-span-7">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-32 rounded-xl border border-[#231F6B]/10 dark:border-[#2E2A64] bg-white dark:bg-[#16143A] animate-pulse"
                />
              ))}
            </div>
          ) : loadError ? (
            <div className="py-10 px-6 text-center rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20">
              <p className="text-sm text-red-700 dark:text-red-400">{loadError}</p>
            </div>
          ) : ratings.length === 0 ? (
            <div className="py-14 px-6 text-center rounded-xl border border-[#231F6B]/12 dark:border-[#34306E] bg-white dark:bg-[#16143A]">
              <MessageSquare
                className="w-8 h-8 mx-auto text-[#231F6B]/30 dark:text-indigo-200/35"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-[#231F6B] dark:text-white">
                {lang === 'bn' ? 'এখনো কোনো রিভিউ জমা পড়েনি' : 'No reviews yet'}
              </p>
              <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
                {lang === 'bn'
                  ? 'সবার আগে আমাদের সার্ভিস সম্পর্কে আপনার অভিজ্ঞতা শেয়ার করুন।'
                  : 'Be the first to share your thoughts about our service.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {visibleRatings.map((item) => {
                  const initial = (item.user_name || 'C').trim().charAt(0).toUpperCase();
                  return (
                    <article
                      key={item.id}
                      className={`p-5 rounded-xl bg-white dark:bg-[#16143A] border transition-colors ${
                        item.is_mine
                          ? 'border-[#F25C05]/50 dark:border-[#F25C05]/60'
                          : 'border-[#231F6B]/12 dark:border-[#34306E]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-[#231F6B] dark:bg-[#F25C05] text-white font-bold text-sm flex items-center justify-center shrink-0">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#231F6B] dark:text-white truncate">
                              {item.user_name}
                              {item.is_mine && (
                                <span className="ml-1.5 text-[11px] font-semibold text-[#D94E00] dark:text-[#FF8A4C]">
                                  ({lang === 'bn' ? 'আপনি' : 'You'})
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60">
                              {formatReviewDate(item.updated_at, lang)}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 pt-0.5">
                          <StarDisplay rating={item.rating} size="sm" />
                        </div>
                      </div>

                      {item.comment ? (
                        <p className="mt-3.5 text-sm leading-relaxed text-[#231F6B]/80 dark:text-indigo-100/80 break-words whitespace-pre-line">
                          {item.comment}
                        </p>
                      ) : (
                        <p className="mt-3.5 text-xs italic text-[#231F6B]/45 dark:text-indigo-200/45">
                          {lang === 'bn'
                            ? `${item.rating} স্টার রেটিং দিয়েছেন।`
                            : `Rated ${item.rating} out of 5 stars.`}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>

              {ratings.length > 6 && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/5 rounded-lg transition-colors cursor-pointer"
                  >
                    {showAll
                      ? lang === 'bn'
                        ? 'কম দেখুন'
                        : 'Show fewer reviews'
                      : lang === 'bn'
                        ? `সবগুলো রিভিউ দেখুন (${ratings.length})`
                        : `Show all ${ratings.length} reviews`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
