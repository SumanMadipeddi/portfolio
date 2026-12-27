import { InterviewType } from "@/types/interview";

export interface DetectionResult {
  isInterview: boolean;
  confidenceScore: number;
  company: string;
  companyDomain: string | null;
  role: string;
  roleDetected: boolean;
  roleCategory: string;
  interviewType: InterviewType;
  roundHint: number | null;
  isFinalRound: boolean;
}

const PERSONAL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
]);

const IGNORE_DOMAINS = new Set([
  ...PERSONAL_DOMAINS,
  "google.com",
  "calendar.google.com",
  "zoom.us",
  "meet.google.com",
  "teams.microsoft.com",
  "greenhouse.io",
  "lever.co",
  "ashbyhq.com",
  "workable.com",
  "smartrecruiters.com",
  "icims.com",
  "myworkday.com",
  "okta.com",
  "docusign.net",
  "calendly.com",
  "linkedin.com",
  "interviewplanner.com",
  "goodtime.io",
  "hackerrank.com",
  "codesignal.com",
  "fireflies.ai",
  "otter.ai",
  "read.ai",
  "lu.ma",
  "eventbrite.com",
]);

const SKIP_SUBDOMAINS = new Set([
  "mail",
  "email",
  "careers",
  "jobs",
  "team",
  "recruiting",
  "talent",
  "calendar",
  "meet",
  "go",
  "info",
  "noreply",
  "no-reply",
]);

const CANDIDATE_TOKENS = ["suman", "madipeddi", "madipeddisuman"];

const STRONG_INTERVIEW_SIGNALS = [
  "interview",
  "recruiter",
  "hiring manager",
  "hiring team",
  "talent partner",
  "talent acquisition",
  "onsite",
  "on-site",
  "on site",
  "coding interview",
  "tech screen",
  "technical screen",
  "phone screen",
  "recruiter screen",
  "system design",
  "take home",
  "take-home",
  "debrief",
  "superday",
  "super day",
  "hirevue",
  "karat",
  "codesignal",
  "loop interview",
  "final round",
  "onsite loop",
];

const NOT_INTERVIEW_SIGNALS = [
  "standup",
  "stand-up",
  "sprint planning",
  "birthday",
  "dentist",
  "doctor",
  "flight",
  "uber",
  "lyft",
  "haircut",
  "1:1 with",
  "one on one",
];

const NOT_INTERVIEW_TITLE_SIGNALS = ["hackathon", "meetup", "webinar", "virtual event", "demo between"];

const ROLE_LABEL = /(?:role|position|job title|job|title|applying for|interview for)\s*[:\-–]\s*([^\n|<]+)/i;

const ROLE_PHRASE =
  /\b((?:founding|staff|senior|sr\.?|principal|lead|head of|member of technical staff|mts)\s+)?(?:applied\s+)?(?:ai|ml|machine learning|software|backend|frontend|full[-\s]?stack|infra(?:structure)?|research|solutions|forward[-\s]?deployed|product|data|security|platform|mobile|ios|android|site reliability|sre)?\s*(?:engineer|engineering|scientist|researcher|architect|manager|designer|intern|swe|sde)\b(?:\s*[,/–-]\s*[A-Za-z][^|\n]{0,40})?/gi;

const JUNK_TITLE =
  /^(interview|intro|intro call|phone screen|recruiter screen|tech screen|technical screen|coding|onsite|on-site|final|final round|round \d+|r\d+|meet|sync|chat|call|conversation|discussion|debrief|hm|hiring manager|google meet|zoom)$/i;

function decodeCalendarText(value: string): string {
  return value
    .replace(/\\n/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function titleCaseBrand(slug: string): string {
  const special: Record<string, string> = {
    openai: "OpenAI",
    anthropic: "Anthropic",
    nvidia: "NVIDIA",
    ibm: "IBM",
    aws: "AWS",
    gcp: "GCP",
  };
  if (special[slug]) return special[slug];
  return slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const DOMAIN_PREFIX = /^(join|get|try|use|hello|go|meet)(?=[a-z0-9]{3,})/;

export function companyKeyFromDomain(domain: string): string {
  const parts = domain.toLowerCase().split(".");
  return SKIP_SUBDOMAINS.has(parts[0]) && parts.length >= 3 ? parts[1] : parts[0];
}

function brandFromText(domain: string, text: string): string | null {
  const brand = companyKeyFromDomain(domain).replace(/[^a-z0-9]/g, "");
  const targets = new Set([brand, brand.replace(DOMAIN_PREFIX, "")]);
  const words = text.slice(0, 4000).match(/[A-Za-z0-9&'.-]+/g) || [];

  for (let i = 0; i < words.length; i++) {
    let compact = "";
    for (let len = 1; len <= 4 && i + len <= words.length; len++) {
      compact += words[i + len - 1].toLowerCase().replace(/[^a-z0-9]/g, "");
      if (compact.length > brand.length) break;
      if (!targets.has(compact)) continue;
      const phrase = words
        .slice(i, i + len)
        .join(" ")
        .replace(/[.,'-]+$/, "");
      if (phrase !== phrase.toLowerCase()) return phrase;
    }
  }
  return null;
}

function companyFromEmail(email: string): { name: string; domain: string } | null {
  const domain = email.split("@")[1]?.toLowerCase().trim();
  if (!domain || IGNORE_DOMAINS.has(domain)) return null;

  const parts = domain.split(".");
  if (parts.length < 2) return null;

  let brand = parts[0];
  if (SKIP_SUBDOMAINS.has(brand) && parts.length >= 3) {
    brand = parts[1];
  }

  const root = parts.slice(-2).join(".");
  if (IGNORE_DOMAINS.has(root) || IGNORE_DOMAINS.has(brand + ".com")) return null;
  if (brand.length < 2) return null;

  return { name: titleCaseBrand(brand), domain };
}

function pickCompanyFromEmails(emails: string[]): { name: string; domain: string } | null {
  const counts = new Map<string, { name: string; domain: string; count: number }>();
  for (const email of emails) {
    if (!email) continue;
    const lower = email.toLowerCase();
    if (CANDIDATE_TOKENS.some((token) => lower.includes(token))) continue;
    const parsed = companyFromEmail(email);
    if (!parsed) continue;
    const current = counts.get(parsed.domain);
    if (current) current.count += 1;
    else counts.set(parsed.domain, { ...parsed, count: 1 });
  }
  let best: { name: string; domain: string; count: number } | null = null;
  for (const value of counts.values()) {
    if (!best || value.count > best.count) best = value;
  }
  return best;
}

function stripCandidateAndCompany(text: string, company: string | null): string {
  let next = text;
  for (const token of CANDIDATE_TOKENS) {
    next = next.replace(new RegExp(token, "ig"), " ");
  }
  if (company) {
    next = next.replace(new RegExp(company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ");
  }
  return next.replace(/\s+/g, " ").trim();
}

function looksLikeRole(segment: string): boolean {
  const value = segment.trim();
  if (value.length < 3 || value.length > 90) return false;
  if (JUNK_TITLE.test(value)) return false;
  return /\b(engineer|engineering|scientist|researcher|architect|manager|designer|intern|founder|founding|staff|mts|swe|sde|pm)\b/i.test(
    value
  );
}

function cleanRole(value: string, company: string | null): string {
  return stripCandidateAndCompany(value, company)
    .replace(/\b(round|r)\s*\d+\b/gi, "")
    .replace(
      /\b(interviews?|screen|screening|onsite|on-site|final|first|second|third|initial|round|intro|introduction|call|your|upcoming|confirmation|invitation|invite)\b/gi,
      ""
    )
    .replace(/\bis scheduled!?/gi, "")
    .replace(/[|<>/()]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—:,.!]+|[\s\-–—:,.!]+$/g, "")
    .replace(/\s+(?:with|at|for)$/i, "")
    .trim();
}

function extractRole(summary: string, description: string, company: string | null): string | null {
  const labeled = `${summary}\n${description}`.match(ROLE_LABEL);
  if (labeled?.[1]) {
    const cleaned = cleanRole(labeled[1], company);
    if (cleaned.length >= 3 && cleaned.length <= 60 && !/https?:|linkedin|duration/i.test(cleaned)) return cleaned;
  }

  const segments = summary.split(/\s*(?:\||–|—|<>|\/)\s*/).map((part) => part.trim()).filter(Boolean);
  const roleSegments = segments
    .map((part) => cleanRole(part, company))
    .filter((part) => looksLikeRole(part));
  if (roleSegments.length > 0) {
    return roleSegments.sort((a, b) => b.length - a.length)[0];
  }

  const haystack = `${summary} ${description}`;
  const phrases: string[] = [];
  let match: RegExpExecArray | null;
  const matcher = new RegExp(ROLE_PHRASE.source, ROLE_PHRASE.flags);
  while ((match = matcher.exec(haystack)) !== null) {
    const phrase = cleanRole(match[0], company);
    if (phrase.length >= 6 && looksLikeRole(phrase)) phrases.push(phrase);
  }
  if (phrases.length > 0) {
    return phrases.sort((a, b) => b.length - a.length)[0];
  }

  const remainder = cleanRole(summary, company);
  if (looksLikeRole(remainder)) return remainder;
  return null;
}

const NON_COMPANY_WORD =
  /^(hr|technical|tech|final|first|second|third|initial|intro|introduction|virtual|video|phone|onsite|your|upcoming|the|new|quick|mle|swe|sde|pm|ml|ai)$/i;

function isCompanyCandidate(value: string): boolean {
  const name = value.trim();
  if (name.length < 2 || name.split(/\s+/).length > 4) return false;
  if (!/^[A-Z0-9]/.test(name)) return false;
  if (JUNK_TITLE.test(name) || NON_COMPANY_WORD.test(name) || looksLikeRole(name)) return false;
  if (/\b(interview|call|meeting|chat|sync|intro)\b/i.test(name)) return false;
  return !CANDIDATE_TOKENS.some((token) => name.toLowerCase().includes(token));
}

function extractCompanyFromTitle(summary: string): string | null {
  const atMatch = summary.match(/@\s*([A-Za-z0-9&.\- ]{2,40})/);
  if (atMatch?.[1] && isCompanyCandidate(atMatch[1])) return atMatch[1].trim();

  const withMatch = summary.match(
    /(?:interview|call|screen|chat|meeting)?\s*(?:with|at)\s+([A-Z][A-Za-z0-9&.\-]*(?:\s+[A-Z][A-Za-z0-9&.\-]*){0,3})/
  );
  if (withMatch?.[1] && isCompanyCandidate(withMatch[1])) return withMatch[1].trim();

  const leadingMatch = summary.match(
    /^([A-Za-z0-9][\w.&'-]*(?:\s+[A-Za-z0-9][\w.&'-]*){0,2}?)\s+(?:(?:first|second|third|final|initial|intro(?:duction)?|technical|onsite)\s+)?interview/i
  );
  if (leadingMatch?.[1] && isCompanyCandidate(leadingMatch[1])) return leadingMatch[1].trim();

  const parenMatch = summary.match(/\(([A-Za-z0-9&.\- ]{2,40})\)/);
  if (parenMatch?.[1] && isCompanyCandidate(parenMatch[1])) return parenMatch[1].trim();

  const parts = summary.split(/\s*[|/]\s*/).map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const named = parts.find((part) => isCompanyCandidate(part));
    if (named) return named;
  }

  return null;
}

export function detectRoundHint(summary: string): { roundHint: number | null; isFinalRound: boolean } {
  const text = summary.toLowerCase();
  const isFinalRound = /\b(final|onsite|on-site|on site|superday|super day)\b/.test(text);
  const numbered = text.match(/\b(?:round|r)\s*(\d)\b/);
  if (numbered) return { roundHint: Number(numbered[1]), isFinalRound };
  if (/\b(second|2nd)\b/.test(text)) return { roundHint: 2, isFinalRound };
  if (/\b(third|3rd)\b/.test(text)) return { roundHint: 3, isFinalRound };
  if (/\b(fourth|4th)\b/.test(text)) return { roundHint: 4, isFinalRound };
  if (/\b(first|1st|initial|intro|introduction|introductory|screening)\b/.test(text)) {
    return { roundHint: 1, isFinalRound };
  }
  return { roundHint: null, isFinalRound };
}

function classifyInterviewType(text: string): InterviewType {
  if (/\b(coding|leetcode|pair programming|codesignal|karat|hackerrank)\b/.test(text)) return "coding";
  if (/\b(system design|architecture)\b/.test(text)) return "system_design";
  if (/\b(take[-\s]?home|hirevue|assessment)\b/.test(text)) return "take_home";
  if (/\b(onsite|on-site|on site|loop|superday|super day)\b/.test(text)) return "onsite";
  if (/\b(final|offer)\b/.test(text)) return "final";
  if (/\b(hiring manager|\bhm\b|hm screen)\b/.test(text)) return "hiring_manager";
  if (/\b(technical|tech screen|vo interview|virtual onsite)\b/.test(text)) return "technical";
  if (/\b(behavioral|values|culture)\b/.test(text)) return "behavioral";
  if (/\b(recruiter|sourcer|talent|intro|screening|phone screen|recruiter screen)\b/.test(text)) return "recruiter";
  return "other";
}

const SCREEN_TITLE = /\b(intro\w*|initial|first interview|quick chat|pre-placement|phone screen|screening)\b/;

function classifyFromTitleThenBody(summary: string, fullText: string): InterviewType {
  const title = summary.toLowerCase();
  const fromTitle = classifyInterviewType(title);
  if (fromTitle !== "other") return fromTitle;
  if (SCREEN_TITLE.test(title)) return "recruiter";
  const fromBody = classifyInterviewType(fullText);
  return fromBody === "final" || fromBody === "onsite" ? "other" : fromBody;
}

function classifyCategory(role: string): string {
  const text = role.toLowerCase();
  if (text.includes("founding")) return "Founding";
  if (text.includes("mts") || text.includes("member of technical staff")) return "MTS";
  if (text.includes("scientist") || text.includes("research")) return "Science / Research";
  if (text.includes("applied ai") || text.includes("applied ml")) return "Applied AI";
  if (text.includes("solutions") || text.includes("forward deployed") || text.includes("fwd")) return "Solutions";
  if (text.includes("backend") || text.includes("infra") || text.includes("sre") || text.includes("platform")) {
    return "Backend / Infra";
  }
  if (text.includes("full") && text.includes("stack")) return "Full-Stack";
  if (/\b(ai|ml|llm|machine learning)\b/.test(text)) return "AI / ML";
  if (text.includes("product") || /\bpm\b/.test(text)) return "Product";
  if (text.includes("engineer") || text.includes("swe") || text.includes("sde")) return "Engineering";
  return "Other";
}

export function detectInterview(event: {
  summary?: string;
  description?: string;
  organizerEmail?: string;
  attendeeEmails?: string[];
  hasVideoMeeting?: boolean;
  location?: string | null;
}): DetectionResult {
  const summary = decodeCalendarText(event.summary || "");
  const description = decodeCalendarText(event.description || "");
  const fullText = `${summary} ${description} ${event.location || ""}`.toLowerCase();

  const emails = [event.organizerEmail || "", ...(event.attendeeEmails || [])].filter(Boolean);
  const fromEmail = pickCompanyFromEmails(emails);
  const fromTitle = extractCompanyFromTitle(summary);
  const company =
    (fromEmail && (brandFromText(fromEmail.domain, `${summary} ${description}`) || fromEmail.name)) ||
    fromTitle ||
    "Unknown company";
  const companyDomain = fromEmail?.domain || null;

  const hasVideoLink =
    Boolean(event.hasVideoMeeting) ||
    /meet\.google\.com|zoom\.us|teams\.microsoft|webex\.com/.test(fullText);
  const locationText = (event.location || "").trim();
  const hasPhysicalLocation = Boolean(
    locationText &&
      !/^(https?:\/\/|www\.)|meet\.google|zoom\.us|teams\.microsoft|webex\.com/i.test(locationText) &&
      !/^remote(\s*\((?:video|virtual|online)\))?$/i.test(locationText)
  );
  const hasMeetingPlace = hasVideoLink || hasPhysicalLocation;

  const strongHits = STRONG_INTERVIEW_SIGNALS.filter((signal) => fullText.includes(signal)).length;
  const summaryLower = summary.toLowerCase();
  const rejected =
    NOT_INTERVIEW_SIGNALS.some((signal) => fullText.includes(signal)) ||
    NOT_INTERVIEW_TITLE_SIGNALS.some((signal) => summaryLower.includes(signal));
  const titleHasSignal = STRONG_INTERVIEW_SIGNALS.some((signal) => summaryLower.includes(signal));
  const isInterview =
    !rejected &&
    (fromEmail || fromTitle || titleHasSignal) &&
    (strongHits > 0 ||
      Boolean(
        fromEmail &&
          (hasMeetingPlace ||
            /\b(screen|round|loop|hm|recruiter|intro|interview)\b/.test(fullText))
      ));

  const extractedRole = extractRole(summary, description, company === "Unknown company" ? null : company);
  const role = extractedRole || (company === "Unknown company" ? summary.slice(0, 80) || "Untitled interview" : `${company} interview`);
  const { roundHint, isFinalRound } = detectRoundHint(summary);
  const detectedType = classifyFromTitleThenBody(summary, fullText);
  const interviewType = isFinalRound && detectedType !== "onsite" ? "final" : detectedType;
  const roleCategory = classifyCategory(extractedRole || "");

  const confidenceScore = Math.min(
    1,
    strongHits * 0.25 + (fromEmail ? 0.35 : 0) + (extractedRole ? 0.3 : 0) + (hasMeetingPlace ? 0.1 : 0)
  );

  return {
    isInterview,
    confidenceScore: Number(confidenceScore.toFixed(2)),
    company,
    companyDomain,
    role,
    roleDetected: Boolean(extractedRole),
    roleCategory,
    interviewType,
    roundHint,
    isFinalRound,
  };
}
