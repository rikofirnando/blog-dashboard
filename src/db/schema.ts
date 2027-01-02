import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

const citext = customType<{ data: string }>({ dataType: () => 'citext' });
const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  email: citext('email').notNull().unique(),
  passwordHash: text('password_hash'),
  emailVerified: boolean('email_verified').notNull().default(false),
  phoneNumber: text('auth_phone_number').unique(),
  phoneNumberVerified: boolean('auth_phone_verified').notNull().default(false),
  telegramChatId: text('telegram_chat_id').unique(),
  recoveryHashes: text('recovery_hashes')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  bio: text('bio'),
  linkedin: text('linkedin'),
  socialUrl: text('social_url'),
  phone: text('phone'),
  instagram: text('instagram'),
  twitter: text('twitter'),
  website: text('website'),
  skills: text('skills')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  avatarUrl: text('avatar_url'),
  isSuperAdmin: boolean('is_super_admin').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  isDummy: boolean('is_dummy').notNull().default(false),
  requireTotp: boolean('require_totp').notNull().default(false),
  sessionLimit: integer('session_limit'),
  totpSecret: text('totp_secret'),
  totpLastStep: integer('totp_last_step'),
  totpEnabled: boolean('totp_enabled').notNull().default(false),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const registrationRequests = pgTable(
  'registration_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    email: citext('email').notNull().unique(),
    phone: text('phone').notNull().unique(),
    contribution: text('contribution').notNull(),
    reason: text('reason').notNull(),
    ipHash: text('ip_hash').notNull(),
    deviceHash: text('device_hash').notNull(),
    validation: text('validation').notNull(),
    passwordHash: text('password_hash'),
    telegramChatId: text('telegram_chat_id'),
    status: text('status', { enum: ['pending', 'approved', 'rejected'] })
      .notNull()
      .default('pending'),
    role: text('role'),
    reviewReason: text('review_reason'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('registration_ip_idx').on(table.ipHash),
    index('registration_device_idx').on(table.deviceHash),
    check('registration_status_check', sql`${table.status} in ('pending', 'approved', 'rejected')`),
  ]
);

export const registrationInvites = pgTable('registration_invites', {
  tokenHash: text('token_hash').primaryKey(),
  email: citext('email').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});

export const betterAuthVerifications = pgTable(
  'better_auth_verifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('better_auth_verification_identifier_idx').on(table.identifier)]
);

export const betterAuthSessions = pgTable(
  'better_auth_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
  },
  (table) => [index('better_auth_sessions_user_idx').on(table.userId)]
);

export const betterAuthAccounts = pgTable(
  'better_auth_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    password: text('password'),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('better_auth_accounts_user_idx').on(table.userId)]
);

export const betterAuthTwoFactors = pgTable('better_auth_two_factors', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })
    .unique(),
  secret: text('secret').notNull(),
  backupCodes: text('backup_codes').notNull(),
  verified: boolean('verified').notNull().default(true),
  failedVerificationCount: integer('failed_verification_count').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
});

export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    publicId: uuid('public_id').notNull().defaultRandom().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipHash: text('ip_hash'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)]
);

export const authTokens = pgTable(
  'auth_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: varchar('purpose', { length: 20 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (table) => [
    check('auth_tokens_purpose_check', sql`${table.purpose} IN ('invite','reset_password')`),
  ]
);

export const authChallenges = pgTable(
  'auth_challenges',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 15 }).notNull(),
    pendingSecret: text('pending_secret'),
    sessionId: text('session_id').references(() => sessions.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('auth_challenges_user_id_idx').on(table.userId),
    check(
      'auth_challenges_kind_check',
      sql`${table.kind} IN ('login', 'login_enroll', 'profile_enroll')`
    ),
  ]
);

export const authRateLimits = pgTable(
  'auth_rate_limits',
  {
    key: text('key').primaryKey(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    attempts: integer('attempts').notNull(),
    failures: integer('failures').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
  },
  (table) => [index('auth_rate_limits_window_idx').on(table.windowStart)]
);

export const permissions = pgTable('permissions', {
  code: varchar('code', { length: 50 }).primaryKey(),
  description: text('description').notNull(),
});

export const otpChallenges = pgTable(
  'otp_challenges',
  {
    id: uuid('id').primaryKey(),
    purpose: text('purpose', { enum: ['login'] }).notNull(),
    channel: text('channel', { enum: ['email', 'whatsapp', 'telegram'] }).notNull(),
    target: text('target').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    lastSentAt: timestamp('last_sent_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('otp_challenge_target_idx').on(
      table.purpose,
      table.channel,
      table.target,
      table.lastSentAt.desc()
    ),
    index('otp_challenge_expiry_idx').on(table.expiresAt),
  ]
);

export const userPermissions = pgTable(
  'user_permissions',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    permission: varchar('permission', { length: 50 })
      .notNull()
      .references(() => permissions.code, { onDelete: 'cascade' }),
    grantedBy: uuid('granted_by').references(() => users.id, { onDelete: 'set null' }),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.permission] })]
);

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  slug: varchar('slug', { length: 120 }).notNull().unique(),
  description: text('description'),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const tags = pgTable('tags', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 60 }).notNull(),
  slug: varchar('slug', { length: 80 }).notNull().unique(),
  description: text('description'),
});

export const series = pgTable('series', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: varchar('title', { length: 150 }).notNull(),
  slug: varchar('slug', { length: 160 }).notNull().unique(),
  description: text('description'),
});

export const media = pgTable(
  'media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    uploaderId: uuid('uploader_id').references(() => users.id, { onDelete: 'set null' }),
    kind: varchar('kind', { length: 10 }).notNull(),
    storagePath: text('storage_path').notNull(),
    status: varchar('status', { length: 12 }).notNull().default('ready'),
    uploadKey: text('upload_key'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    unreferencedAt: timestamp('unreferenced_at', { withTimezone: true }).defaultNow(),
    posterPath: text('poster_path'),
    variants: jsonb('variants')
      .notNull()
      .default(sql`'{}'::jsonb`),
    originalName: text('original_name'),
    mimeType: varchar('mime_type', { length: 100 }).notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'bigint' }).notNull(),
    width: integer('width'),
    height: integer('height'),
    durationSec: numeric('duration_sec', { precision: 10, scale: 2 }),
    blurhash: text('blurhash'),
    altText: text('alt_text'),
    source: varchar('source', { length: 20 }).notNull().default('upload'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('media_unreferenced_idx').on(table.unreferencedAt),
    check('media_status_check', sql`${table.status} IN ('pending','ready','failed')`),
    check('media_kind_check', sql`${table.kind} IN ('image','video','audio','file')`),
  ]
);

export const posts = pgTable(
  'posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 255 }).notNull(),
    permalink: varchar('permalink', { length: 255 }).notNull().unique(),
    permalinkMode: varchar('permalink_mode', { length: 9, enum: ['automatic', 'custom'] })
      .notNull()
      .default('custom'),
    language: varchar('language', { length: 5 }).notNull().default('id'),
    translationGroupId: uuid('translation_group_id'),
    contentJson: jsonb('content_json').notNull(),
    contentHtml: text('content_html').notNull(),
    excerpt: text('excerpt'),
    toc: jsonb('toc')
      .notNull()
      .default(sql`'[]'::jsonb`),
    wordCount: integer('word_count').notNull().default(0),
    readingMinutes: integer('reading_minutes').notNull().default(1),
    coverMediaId: uuid('cover_media_id').references(() => media.id, { onDelete: 'set null' }),
    coverAlt: text('cover_alt'),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    seriesId: uuid('series_id').references(() => series.id, { onDelete: 'set null' }),
    seriesOrder: integer('series_order'),
    seoTitle: varchar('seo_title', { length: 255 }),
    metaDescription: varchar('meta_description', { length: 320 }),
    canonicalUrl: text('canonical_url'),
    noindex: boolean('noindex').notNull().default(false),
    isFeatured: boolean('is_featured').notNull().default(false),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    commentMode: varchar('comment_mode', { length: 20 }).notNull().default('allow'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    searchVector: tsvector('search_vector'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('posts_language_check', sql`${table.language} IN ('id','en')`),
    check('posts_permalink_mode_check', sql`${table.permalinkMode} IN ('automatic','custom')`),
    check(
      'posts_status_check',
      sql`${table.status} IN ('draft','scheduled','published','archived')`
    ),
    check(
      'posts_comment_mode_check',
      sql`${table.commentMode} IN ('allow','disallow_show','disallow_hide')`
    ),
    check(
      'posts_published_at_check',
      sql`${table.status} NOT IN ('published','scheduled') OR ${table.publishedAt} IS NOT NULL`
    ),
    unique().on(table.translationGroupId, table.language),
    index('posts_public_idx')
      .on(table.status, table.publishedAt.desc().nullsFirst())
      .where(sql`${table.deletedAt} IS NULL`),
    index('posts_category_idx').on(table.categoryId),
    index('posts_search_idx').using('gin', table.searchVector),
    index('posts_title_trgm').using('gin', table.title.op('gin_trgm_ops')),
  ]
);

export const postTags = pgTable(
  'post_tags',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.tagId] }),
    index('post_tags_tag_id_idx').on(table.tagId),
  ]
);

export const postMedia = pgTable(
  'post_media',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    mediaId: uuid('media_id')
      .notNull()
      .references(() => media.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.mediaId] }),
    index('post_media_media_id_idx').on(table.mediaId),
  ]
);

export const postRevisions = pgTable(
  'post_revisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    contentJson: jsonb('content_json').notNull(),
    editorId: uuid('editor_id').references(() => users.id, { onDelete: 'set null' }),
    reason: varchar('reason', { length: 20 }).notNull().default('autosave'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('post_revisions_post_id_created_at_idx').on(
      table.postId,
      table.createdAt.desc().nullsFirst()
    ),
  ]
);

export const postRedirects = pgTable('post_redirects', {
  oldPermalink: varchar('old_permalink', { length: 255 }).primaryKey(),
  postId: uuid('post_id')
    .notNull()
    .references(() => posts.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const comments = pgTable(
  'comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id').references((): AnyPgColumn => comments.id, { onDelete: 'cascade' }),
    authorName: varchar('author_name', { length: 80 }).notNull(),
    authorEmail: citext('author_email'),
    authorUrl: text('author_url'),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    bodyHash: text('body_hash'),
    visitorHash: text('visitor_hash'),
    filtered: boolean('filtered').notNull().default(false),
    status: varchar('status', { length: 10 }).notNull().default('pending'),
    ipHash: text('ip_hash'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('comments_body_check', sql`char_length(${table.body}) <= 2000`),
    check(
      'comments_status_check',
      sql`${table.status} IN ('pending','approved','spam','rejected','hidden')`
    ),
    uniqueIndex('comments_post_body_hash_idx').on(table.postId, table.bodyHash),
    index('comments_parent_id_idx').on(table.parentId),
    index('comments_post_id_status_created_at_idx').on(table.postId, table.status, table.createdAt),
    index('comments_approved_email_visitor_idx')
      .on(table.authorEmail, table.visitorHash)
      .where(sql`${table.status} = 'approved' AND ${table.userId} IS NULL`),
  ]
);

export const commentLikes = pgTable(
  'comment_likes',
  {
    commentId: uuid('comment_id')
      .notNull()
      .references(() => comments.id, { onDelete: 'cascade' }),
    visitor: text('visitor').notNull(),
  },
  (table) => [primaryKey({ columns: [table.commentId, table.visitor] })]
);

export const dashboardNotifications = pgTable('dashboard_notifications', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  kind: text('kind', {
    enum: [
      'comment',
      'pending',
      'scheduled',
      'published',
      'feedback',
      'ad_request',
      'registration',
      'security',
    ],
  }).notNull(),
  targetRef: text('target_ref'),
  postId: uuid('post_id').references(() => posts.id, { onDelete: 'cascade' }),
  submissionId: uuid('submission_id').references(() => publicSubmissions.id, {
    onDelete: 'cascade',
  }),
  commentId: uuid('comment_id').references(() => comments.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  rule: text('rule'),
  actorName: text('actor_name'),
  airingAt: timestamp('airing_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const dashboardNotificationReads = pgTable(
  'dashboard_notification_reads',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    notificationId: bigint('notification_id', { mode: 'bigint' })
      .notNull()
      .references(() => dashboardNotifications.id, { onDelete: 'cascade' }),
    hiddenAt: timestamp('hidden_at', { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.notificationId] })]
);

export const importJobs = pgTable(
  'import_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    status: varchar('status', { length: 20 }).notNull().default('queued'),
    sourceFile: text('source_file').notNull(),
    source: text('source', { enum: ['notion', 'markdown'] })
      .notNull()
      .default('notion'),
    fileNames: text('file_names')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    historyHidden: boolean('history_hidden').notNull().default(false),
    progress: integer('progress').notNull().default(0),
    report: jsonb('report')
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'import_jobs_status_check',
      sql`${table.status} IN ('queued','running','completed','failed')`
    ),
  ]
);

export const adBannerStats = pgTable('ad_banner_stats', {
  bannerId: uuid('banner_id').primaryKey(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  deletedBanner: jsonb('deleted_banner'),
  views: bigint('views', { mode: 'number' }).notNull().default(0),
  clicks: bigint('clicks', { mode: 'number' }).notNull().default(0),
}, (table) => [index('ad_banner_stats_deleted_at_idx').on(table.deletedAt).where(sql`${table.deletedAt} IS NOT NULL`)]);

export const adBannerDailyStats = pgTable('ad_banner_daily_stats', {
  bannerId: uuid('banner_id').notNull(),
  date: date('date').notNull(),
  views: bigint('views', { mode: 'number' }).notNull().default(0),
  clicks: bigint('clicks', { mode: 'number' }).notNull().default(0),
  dismissals: bigint('dismissals', { mode: 'number' }).notNull().default(0),
}, (table) => [
  primaryKey({ columns: [table.bannerId, table.date] }),
  index('ad_banner_daily_stats_date_idx').on(table.date),
]);

export const siteSettings = pgTable('site_settings', {
  key: varchar('key', { length: 80 }).primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial('id', { mode: 'bigint' }).primaryKey(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 60 }).notNull(),
    targetType: varchar('target_type', { length: 30 }),
    targetId: text('target_id'),
    metadata: jsonb('metadata')
      .notNull()
      .default(sql`'{}'::jsonb`),
    ipHash: text('ip_hash'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('audit_logs_created_at_idx').on(table.createdAt.desc().nullsFirst())]
);

export const schedulerRules = pgTable(
  'scheduler_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 80 }).notNull(),
    schedule: jsonb('schedule').$type<import('../lib/scheduler-input').RuleSchedule>(),
    templateNumber: integer('template_number').unique(),
    dayMode: text('day_mode', { enum: ['daily', 'weekday', 'weekend', 'days'] }),
    days: jsonb('days').$type<number[]>().notNull(),
    hour: integer('hour').notNull(),
    minute: integer('minute').notNull(),
    target: text('target', { enum: ['publish', 'social', 'both'] }).notNull(),
    active: boolean('active').notNull().default(false),
    platforms: jsonb('platforms')
      .$type<import('../lib/scheduler-input').SocialPlatform[]>()
      .notNull(),
    format: text('format', { enum: ['post', 'story', 'both'] }).notNull(),
  },
  (table) => [
    check(
      'scheduler_rules_time_check',
      sql`${table.hour} between 0 and 23 and ${table.minute} between 0 and 59`
    ),
  ]
);

export const schedulerTasks = pgTable(
  'scheduler_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    ruleId: uuid('rule_id').references(() => schedulerRules.id, { onDelete: 'set null' }),
    target: text('target', { enum: ['publish', 'social'] }).notNull(),
    platforms: jsonb('platforms')
      .$type<import('../lib/scheduler-input').SocialPlatform[]>()
      .notNull(),
    format: text('format', { enum: ['post', 'story', 'both'] }).notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    leaseUntil: timestamp('lease_until', { withTimezone: true }),
    attempts: integer('attempts').notNull().default(0),
    status: text('status', {
      enum: ['queued', 'running', 'published', 'dispatched', 'failed', 'cancelled'],
    })
      .notNull()
      .default('queued'),
    message: text('message'),
  },
  (table) => [
    index('scheduler_tasks_due_idx')
      .on(table.dueAt)
      .where(sql`${table.status} in ('queued', 'running')`),
    index('scheduler_tasks_rule_idx').on(table.ruleId),
  ]
);

export const articleVisits = pgTable(
  'article_visits',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    day: varchar('day', { length: 10 }).notNull(),
    reader: text('reader').notNull(),
    views: integer('views').notNull().default(1),
  },
  (table) => [primaryKey({ columns: [table.postId, table.day, table.reader] })]
);

export const articleHourlyViews = pgTable(
  'article_hourly_views',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    hour: integer('hour').notNull(),
    views: bigint('views', { mode: 'number' }).notNull().default(1),
  },
  (table) => [
    primaryKey({ columns: [table.day, table.hour, table.postId] }),
    check('article_hourly_views_hour_check', sql`${table.hour} between 0 and 23`),
    index('article_hourly_views_post_idx').on(table.postId),
  ]
);

export const articleReactions = pgTable(
  'article_reactions',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    visitor: text('visitor').notNull(),
    session: text('session'),
    reaction: text('reaction', {
      enum: ['like', 'love', 'strong', 'clapping', 'salute', 'okay'],
    }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.postId, table.visitor] }),
    uniqueIndex('article_reactions_session_idx').on(table.postId, table.session),
  ]
);

export const publicSubmissions = pgTable(
  'public_submissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind', { enum: ['feedback', 'ad_request'] }).notNull(),
    status: text('status', { enum: ['new', 'replied', 'archived', 'approved', 'rejected'] })
      .notNull()
      .default('new'),
    name: varchar('name', { length: 120 }).notNull(),
    email: varchar('email', { length: 254 }).notNull(),
    category: text('category').notNull(),
    positions: text('positions').array(),
    phone: varchar('phone', { length: 16 }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('public_submissions_kind_created_idx').on(table.kind, table.createdAt)]
);

export const submissionReplies = pgTable('submission_replies', {
  id: uuid('id').primaryKey(),
  submissionId: uuid('submission_id')
    .notNull()
    .references(() => publicSubmissions.id, { onDelete: 'cascade' }),
  channel: text('channel', { enum: ['email', 'whatsapp'] }).notNull(),
  messageHash: text('message_hash').notNull(),
  state: text('state', { enum: ['sending', 'manual', 'sent'] })
    .notNull()
    .default('sending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export * from './practice-schema';

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 254 }).notNull().unique(),
  status: text('status', { enum: ['pending', 'active', 'unsubscribed'] }).notNull().default('pending'),
  confirmTokenHash: text('confirm_token_hash').unique(),
  unsubscribeTokenHash: text('unsubscribe_token_hash').unique(),
  subscribedAt: timestamp('subscribed_at', { withTimezone: true }).notNull().defaultNow(),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
  lastNotifiedAt: timestamp('last_notified_at', { withTimezone: true }),
  lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check('newsletter_email_normalized', sql`${table.email} = lower(btrim(${table.email}))`),
  check('newsletter_status_check', sql`${table.status} IN ('pending','active','unsubscribed')`),
]);

const resourceColumns = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  category: text("category").notNull(),
  isFeatured: boolean("is_featured").notNull().default(false),
  status: text("status", {enum:["draft","published"]}).notNull().default("draft"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
  updatedAt: timestamp("updated_at",{withTimezone:true}).notNull().defaultNow(),
  publishedAt: timestamp("published_at",{withTimezone:true}),
});

export const downloadItems = pgTable("download_items", {
  ...resourceColumns(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  description: text("description"),
  version: text("version"),
  platformTags: jsonb("platform_tags").$type<string[]>().notNull().default([]),
  techStack: jsonb("tech_stack").$type<string[]>().notNull().default([]),
  githubUrl: text("github_url"),
  downloadUrl: text("download_url"),
  demoUrl: text("demo_url"),
  docsUrl: text("docs_url"),
  coverImageUrl: text("cover_image_url"),
  iconKey: text("icon_key"),
  license: text("license"),
}, t => [
  index("downloads_listing").on(t.status,t.isFeatured,t.sortOrder),
  check("downloads_status",sql`${t.status} in ('draft','published')`),
]);

export const interviewQuestions = pgTable("interview_questions", {
  ...resourceColumns(),
  question: text("question").notNull(),
  level: text("level",{enum:["junior","mid","senior"]}).notNull(),
  shortAnswer: text("short_answer").notNull(),
  fullAnswer: text("full_answer").notNull(),
  tips: text("tips"),
  aiNotes: text("ai_notes"),
  referencesJson: jsonb("references_json").$type<{label:string;url:string}[]>().notNull().default([]),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
}, t => [
  index("interviews_listing").on(t.status,t.isFeatured,t.sortOrder),
  check("interviews_status",sql`${t.status} in ('draft','published')`),
  check("interviews_level",sql`${t.level} in ('junior','mid','senior')`),
]);
