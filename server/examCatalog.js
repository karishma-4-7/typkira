const SORTS = {
  popular: "attempts DESC, participants DESC, e.name COLLATE NOCASE ASC",
  participants: "participants DESC, attempts DESC, e.name COLLATE NOCASE ASC",
  attempted: "attempts DESC, participants DESC, e.name COLLATE NOCASE ASC",
  added: "e.created_at DESC, e.name COLLATE NOCASE ASC",
  updated: "last_updated_at DESC, e.name COLLATE NOCASE ASC",
  alphabetical: "e.name COLLATE NOCASE ASC, ep.name COLLATE NOCASE ASC",
};

function boundedInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function publicRules(row) {
  if (row.verificationStatus !== "verified"
    || row.ruleVersionVerificationStatus !== "verified"
    || row.ruleVersion == null
    || row.ruleConfigJson == null) return null;
  try {
    const parsed = JSON.parse(row.ruleConfigJson);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function profileListSql(where) {
  return `
    SELECT
      rp.id,
      e.id AS examId,
      e.slug AS examSlug,
      e.name AS examName,
      o.id AS organizationId,
      o.name AS organization,
      o.slug AS organizationSlug,
      c.name AS category,
      c.slug AS categorySlug,
      e.state,
      ep.id AS postId,
      ep.name AS postName,
      ec.id AS cycleId,
      ec.cycle_label AS recruitmentCycle,
      ec.notification_date AS notificationDate,
      rp.stage_name AS stageName,
      rp.language,
      rp.typing_mode AS typingMode,
      rp.verification_status AS verificationStatus,
      rv.id AS ruleVersionId,
      rv.version AS ruleVersion,
      rv.verification_status AS ruleVersionVerificationStatus,
      rv.rule_config_json AS ruleConfigJson,
      rv.source_url AS sourceUrl,
      rv.approved_at AS rulesVerifiedAt,
      e.created_at AS createdAt,
      MAX(e.updated_at, ep.updated_at, ec.updated_at, rp.updated_at, COALESCE(rv.created_at, rp.updated_at)) AS last_updated_at,
      COUNT(DISTINCT a.user_id) AS participants,
      COUNT(a.id) AS attempts
    FROM exam_rule_profiles rp
    JOIN exams e ON e.id = rp.exam_id
    JOIN exam_organizations o ON o.id = e.organization_id
    LEFT JOIN exam_categories c ON c.id = e.category_id
    JOIN exam_posts ep ON ep.id = rp.post_id AND ep.exam_id = e.id
    JOIN exam_cycles ec ON ec.id = rp.cycle_id AND ec.post_id = ep.id
    LEFT JOIN exam_rule_versions rv ON rv.profile_id = rp.id
      AND rv.version = rp.active_version AND rv.publication_status = 'published'
    LEFT JOIN exam_attempts a ON a.rule_profile_id = rp.id AND a.status = 'submitted'
    WHERE e.publication_status = 'published' AND rp.is_active = 1 ${where}
    GROUP BY rp.id
  `;
}

export function listExamProfiles(db, filters = {}) {
  const conditions = [];
  const values = [];
  const q = typeof filters.q === "string" ? filters.q.trim().slice(0, 120) : "";
  if (q) {
    conditions.push(`(e.name LIKE ? COLLATE NOCASE OR ep.name LIKE ? COLLATE NOCASE OR o.name LIKE ? COLLATE NOCASE OR ec.cycle_label LIKE ? COLLATE NOCASE)`);
    const pattern = `%${q}%`;
    values.push(pattern, pattern, pattern, pattern);
  }
  if (typeof filters.state === "string" && filters.state.trim()) {
    conditions.push("e.state = ?");
    values.push(filters.state.trim().slice(0, 80));
  }
  if (typeof filters.organization === "string" && filters.organization.trim()) {
    conditions.push("o.slug = ?");
    values.push(filters.organization.trim().slice(0, 100));
  }
  if (typeof filters.category === "string" && filters.category.trim()) {
    conditions.push("c.slug = ?");
    values.push(filters.category.trim().slice(0, 100));
  }
  if (typeof filters.language === "string" && filters.language.trim()) {
    conditions.push("rp.language = ?");
    values.push(filters.language.trim().slice(0, 32));
  }
  if (typeof filters.testType === "string" && filters.testType.trim()) {
    conditions.push("rp.typing_mode = ?");
    values.push(filters.testType.trim().slice(0, 40));
  }
  if (typeof filters.verificationStatus === "string" && filters.verificationStatus.trim()) {
    conditions.push("rp.verification_status = ?");
    values.push(filters.verificationStatus.trim().slice(0, 40));
  }

  const where = conditions.length ? `AND ${conditions.join(" AND ")}` : "";
  const sort = SORTS[filters.sort] || SORTS.popular;
  const limit = boundedInteger(filters.limit, 20, 1, 50);
  const page = boundedInteger(filters.page, 1, 1, 1_000_000);
  const offset = (page - 1) * limit;
  const baseSql = profileListSql(where);
  const count = db.prepare(`SELECT COUNT(*) AS total FROM (${baseSql})`).get(...values).total;
  const rows = db.prepare(`${baseSql} ORDER BY ${sort} LIMIT ? OFFSET ?`).all(...values, limit, offset);

  return {
    items: rows.map((row) => {
      const rules = publicRules(row);
      return ({
      id: row.id,
      examId: row.examId,
      examSlug: row.examSlug,
      examName: row.examName,
      organizationId: row.organizationId,
      organization: row.organization,
      organizationSlug: row.organizationSlug,
      category: row.category,
      categorySlug: row.categorySlug,
      state: row.state,
      postId: row.postId,
      postName: row.postName,
      cycleId: row.cycleId,
      recruitmentCycle: row.recruitmentCycle,
      notificationDate: row.notificationDate,
      stageName: row.stageName,
      language: row.language,
      typingMode: row.typingMode,
      verificationStatus: rules ? "verified" : row.verificationStatus === "verified" ? "under-verification" : row.verificationStatus,
      activeRuleVersion: row.ruleVersion,
      rules,
      sourceUrl: row.sourceUrl,
      rulesVerifiedAt: row.rulesVerifiedAt,
      participants: row.participants,
      attempts: row.attempts,
      createdAt: row.createdAt,
      updatedAt: row.last_updated_at,
      popularity: row.attempts,
    });
    }),
    page,
    limit,
    total: count,
    totalPages: Math.ceil(count / limit),
  };
}

export function getExamProfile(db, profileId) {
  const row = db.prepare(`
    SELECT rp.id, rp.verification_status, rp.stage_name, rp.language, rp.typing_mode,
      rp.active_version, e.id AS examId, e.slug AS examSlug, e.name AS examName,
      e.description, e.state, e.created_at AS examCreatedAt,
      o.id AS organizationId, o.name AS organization, o.homepage_url AS organizationUrl,
      c.name AS category, c.slug AS categorySlug,
      ep.id AS postId, ep.name AS postName,
      ec.id AS cycleId, ec.cycle_label AS recruitmentCycle,
      ec.notification_date AS notificationDate, ec.status AS cycleStatus,
      rv.id AS ruleVersionId, rv.version AS ruleVersion,
      rv.rule_config_json AS ruleConfigJson, rv.source_url AS sourceUrl,
      rv.effective_at AS effectiveAt, rv.expires_at AS expiresAt,
      rv.verification_status AS versionVerificationStatus,
      rv.publication_status AS versionPublicationStatus,
      rv.approved_at AS rulesVerifiedAt, rv.approved_by AS approvedBy,
      COALESCE(attempt_stats.participants, 0) AS participants,
      COALESCE(attempt_stats.attempts, 0) AS attempts
    FROM exam_rule_profiles rp
    JOIN exams e ON e.id = rp.exam_id
    JOIN exam_organizations o ON o.id = e.organization_id
    LEFT JOIN exam_categories c ON c.id = e.category_id
    JOIN exam_posts ep ON ep.id = rp.post_id AND ep.exam_id = e.id
    JOIN exam_cycles ec ON ec.id = rp.cycle_id AND ec.post_id = ep.id
    LEFT JOIN exam_rule_versions rv ON rv.profile_id = rp.id AND rv.version = rp.active_version
    LEFT JOIN (
      SELECT rule_profile_id, COUNT(DISTINCT user_id) AS participants, COUNT(*) AS attempts
      FROM exam_attempts WHERE status = 'submitted' GROUP BY rule_profile_id
    ) attempt_stats ON attempt_stats.rule_profile_id = rp.id
    WHERE rp.id = ? AND rp.is_active = 1 AND e.publication_status = 'published'
  `).get(profileId);
  if (!row) return null;
  const ruleConfiguration = row.versionPublicationStatus === "published"
    && row.versionVerificationStatus === "verified"
    && row.verification_status === "verified"
    ? (() => {
      try {
        const parsed = JSON.parse(row.ruleConfigJson);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
      } catch { return null; }
    })()
    : null;
  const source = row.ruleVersionId ? db.prepare(`
    SELECT n.id, n.title, n.official_url AS officialUrl, n.notification_date AS notificationDate,
      n.document_sha256 AS documentSha256
    FROM exam_sources s JOIN exam_notifications n ON n.id = s.notification_id
    WHERE s.exam_id = ? ORDER BY n.notification_date DESC LIMIT 1
  `).get(row.examId) : null;
  const verified = row.verification_status === "verified"
    && row.versionVerificationStatus === "verified"
    && row.versionPublicationStatus === "published"
    && Boolean(ruleConfiguration);
  return {
    id: row.id,
    examId: row.examId,
    examSlug: row.examSlug,
    examName: row.examName,
    description: row.description,
    organizationId: row.organizationId,
    organization: row.organization,
    organizationUrl: row.organizationUrl,
    category: row.category,
    categorySlug: row.categorySlug,
    state: row.state,
    postId: row.postId,
    postName: row.postName,
    cycleId: row.cycleId,
    recruitmentCycle: row.recruitmentCycle,
    notificationDate: row.notificationDate,
    cycleStatus: row.cycleStatus,
    stageName: row.stage_name,
    language: row.language,
    typingMode: row.typing_mode,
    verificationStatus: verified ? "verified" : row.verification_status,
    ruleVersionId: row.ruleVersionId,
    ruleVersion: row.ruleVersion,
    effectiveAt: row.effectiveAt,
    expiresAt: row.expiresAt,
    rulesVerifiedAt: verified ? row.rulesVerifiedAt : null,
    participants: row.participants,
    attempts: row.attempts,
    verified,
    ruleConfiguration: verified ? ruleConfiguration : null,
    source: source || (row.sourceUrl ? { officialUrl: row.sourceUrl } : null),
  };
}

export function getExamFilterOptions(db) {
  const base = `
    FROM exam_rule_profiles rp
    JOIN exams e ON e.id = rp.exam_id
    JOIN exam_organizations o ON o.id = e.organization_id
    LEFT JOIN exam_categories c ON c.id = e.category_id
    JOIN exam_posts ep ON ep.id = rp.post_id AND ep.exam_id = e.id
    JOIN exam_cycles ec ON ec.id = rp.cycle_id AND ec.post_id = ep.id
    WHERE e.publication_status = 'published' AND rp.is_active = 1
  `;
  return {
    states: db.prepare(`SELECT DISTINCT e.state AS value FROM exam_rule_profiles rp JOIN exams e ON e.id = rp.exam_id JOIN exam_posts ep ON ep.id = rp.post_id JOIN exam_cycles ec ON ec.id = rp.cycle_id WHERE e.publication_status = 'published' AND rp.is_active = 1 ORDER BY value COLLATE NOCASE`).all(),
    organizations: db.prepare(`SELECT DISTINCT o.slug AS value, o.name AS label ${base} ORDER BY label COLLATE NOCASE`).all(),
    categories: db.prepare(`SELECT DISTINCT c.slug AS value, c.name AS label ${base} AND c.slug IS NOT NULL ORDER BY label COLLATE NOCASE`).all(),
    languages: db.prepare(`SELECT DISTINCT rp.language AS value ${base} ORDER BY value COLLATE NOCASE`).all(),
    testTypes: db.prepare(`SELECT DISTINCT rp.typing_mode AS value ${base} ORDER BY value COLLATE NOCASE`).all(),
  };
}

export function getPublishedExamRules(db, profileId) {
  const profile = getExamProfile(db, profileId);
  if (!profile) return null;
  if (!profile.verified || !profile.ruleConfiguration) {
    return {
      profileId,
      verificationStatus: profile.verification_status,
      message: "This profile does not have an approved and published official rule version.",
      rules: null,
    };
  }
  return {
    profileId,
    examId: profile.examId,
    postId: profile.postId,
    cycleId: profile.cycleId,
    language: profile.language,
    stageName: profile.stage_name,
    ruleVersionId: profile.ruleVersionId,
    ruleVersion: profile.ruleVersion,
    effectiveAt: profile.effectiveAt,
    expiresAt: profile.expiresAt,
    sourceUrl: profile.source?.officialUrl || profile.sourceUrl,
    verifiedAt: profile.rulesVerifiedAt,
    rules: profile.ruleConfiguration,
  };
}

export function listExamPassages(db, profileId, options = {}) {
  const limit = boundedInteger(options.limit, 20, 1, 50);
  const page = boundedInteger(options.page, 1, 1, 1_000_000);
  const language = typeof options.language === "string" ? options.language.trim().slice(0, 32) : "";
  const conditions = ["m.rule_profile_id = ?", "p.publication_status = 'published'", "p.review_status = 'approved'"];
  const values = [profileId];
  if (language) { conditions.push("p.language = ?"); values.push(language); }
  const where = conditions.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) AS total FROM passage_exam_mappings m JOIN passages p ON p.id = m.passage_id WHERE ${where}`).get(...values).total;
  const items = db.prepare(`
    SELECT p.id, p.title, p.language, p.difficulty, p.format, p.word_count AS wordCount,
      p.character_count AS characterCount, p.grapheme_count AS graphemeCount,
      p.keystroke_count AS keystrokeCount, p.source_type AS sourceType,
      p.review_status AS reviewStatus, p.updated_at AS updatedAt
    FROM passage_exam_mappings m JOIN passages p ON p.id = m.passage_id
    WHERE ${where}
    ORDER BY p.difficulty, p.title COLLATE NOCASE LIMIT ? OFFSET ?
  `).all(...values, limit, (page - 1) * limit);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

export function getExamPassage(db, profileId, passageId) {
  return db.prepare(`SELECT p.id, p.title, p.language, p.difficulty, p.word_count AS wordCount,
      p.content, p.font_family AS fontFamily, p.keyboard_layout AS keyboardLayout
    FROM passage_exam_mappings m JOIN passages p ON p.id = m.passage_id
    WHERE m.rule_profile_id = ? AND p.id = ?
      AND p.publication_status = 'published' AND p.review_status = 'approved'`)
    .get(profileId, passageId) || null;
}

export function getExamLeaderboard(db, profileId, options = {}) {
  return getExamLeaderboardDetails(db, profileId, options).entries;
}

export function getExamLeaderboardDetails(db, profileId, options = {}) {
  const period = ["day", "week", "month", "all"].includes(options.period) ? options.period : "all";
  const windowMs = { day: 86400000, week: 7 * 86400000, month: 30 * 86400000 }[period];
  const since = windowMs ? new Date(Date.now() - windowMs).toISOString() : "1970-01-01T00:00:00.000Z";
  const limit = boundedInteger(options.limit, 10, 1, 100);
  const getRows = db.prepare(`
    SELECT u.id AS userId, u.display_name AS displayName, u.leaderboard_public AS leaderboardPublic,
      r.speed_measure AS speedMeasure,
      MAX(r.net_speed) AS bestSpeed, AVG(r.accuracy) AS averageAccuracy,
      COUNT(r.id) AS attempts, ec.cycle_label AS recruitmentCycle
    FROM exam_attempts a
    JOIN typing_results r ON r.attempt_id = a.id
    JOIN users u ON u.id = a.user_id
    JOIN exam_rule_profiles rp ON rp.id = a.rule_profile_id
    JOIN exam_cycles ec ON ec.id = rp.cycle_id
    WHERE a.rule_profile_id = ? AND a.mode = 'test' AND a.status = 'submitted'
      AND r.validation_status = 'valid' AND r.qualification_status = 'qualified'
      AND (u.leaderboard_public = 1 OR u.id = ?) AND u.status = 'active' AND r.created_at >= ?
    GROUP BY u.id, r.speed_measure, ec.cycle_label
    ORDER BY bestSpeed DESC, averageAccuracy DESC, attempts DESC
  `);
  const rows = options.currentUserId
    ? getRows.all(profileId, options.currentUserId, since)
    : getRows.all(profileId, "", since);
  const publicRows = rows.filter((row) => Boolean(row.leaderboardPublic)).slice(0, limit);
  const entries = publicRows.map(({ userId: _userId, leaderboardPublic: _public, ...row }, index) => ({ rank: index + 1, ...row }));
  const ownRow = options.currentUserId ? rows.find((row) => row.userId === options.currentUserId) : null;
  const myRank = ownRow ? {
    rank: rows.findIndex((row) => row.userId === options.currentUserId) + 1,
    displayName: ownRow.displayName,
    speedMeasure: ownRow.speedMeasure,
    bestSpeed: ownRow.bestSpeed,
    averageAccuracy: ownRow.averageAccuracy,
    attempts: ownRow.attempts,
    leaderboardPublic: Boolean(ownRow.leaderboardPublic),
  } : null;
  return { entries, myRank };
}
