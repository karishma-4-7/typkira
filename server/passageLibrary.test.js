import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWikipediaPassage, getCuratedTopicPool, normalizeExcludedWikipediaUrls } from "./passageLibrary.js";

const articleText = `${Array.from({ length: 120 }, (_, index) => `practice${index}`).join(" ")}.`;

afterEach(() => vi.unstubAllGlobals());

describe("fetchWikipediaPassage", () => {
  it("searches a requested English topic and returns an attributed passage", async () => {
    const mockFetch = vi.fn(async (input) => {
      const url = new URL(String(input));
      if (url.searchParams.get("list") === "search") {
        return new Response(JSON.stringify({ query: { search: [{ title: "Renewable energy" }] } }), { status: 200 });
      }
      return new Response(JSON.stringify({
        query: { pages: { "42": { title: "Renewable energy", extract: articleText } } },
      }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const passage = await fetchWikipediaPassage({
      language: "english",
      examCategory: "Science & Nature",
      topic: "renewable energy",
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(String(mockFetch.mock.calls[0][0])).toContain("en.wikipedia.org/w/api.php");
    expect(passage.title).toBe("Wikipedia: Renewable energy");
    expect(passage.wordCount).toBe(120);
    expect(passage.sourceUrl).toBe("https://en.wikipedia.org/wiki/Renewable_energy");
    expect(passage.source).toContain("CC BY-SA 4.0");
    expect(passage.licenseUrl).toBe("https://creativecommons.org/licenses/by-sa/4.0/");
  });

  it("provides broad English and Hindi topic collections", () => {
    const topics = getCuratedTopicPool();
    for (const collection of ["General Knowledge", "Science & Nature", "Technology & Society", "History & Culture", "Work & Society"]) {
      expect(topics[collection].english.length).toBeGreaterThanOrEqual(8);
      expect(topics[collection].hindi.length).toBeGreaterThanOrEqual(8);
    }
  });

  it("does not silently replace a short requested topic with an unrelated article", async () => {
    const mockFetch = vi.fn(async (input) => {
      const url = new URL(String(input));
      if (url.searchParams.get("list") === "search") {
        return new Response(JSON.stringify({ query: { search: [{ title: "Climate change" }] } }), { status: 200 });
      }
      return new Response(JSON.stringify({
        query: { pages: { "8": { title: "Climate change", extract: "Climate change affects the environment." } } },
      }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);

    await expect(fetchWikipediaPassage({
      language: "hindi",
      examCategory: "Science & Nature",
      topic: "जलवायु परिवर्तन",
    })).rejects.toThrow("introduction was too short");
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});

describe("normalizeExcludedWikipediaUrls", () => {
  it("accepts only unique HTTPS article URLs for the selected language", () => {
    expect(normalizeExcludedWikipediaUrls([
      "https://en.wikipedia.org/wiki/Climate_change?oldid=5",
      "https://en.wikipedia.org/wiki/Climate_change",
      "http://en.wikipedia.org/wiki/Water",
      "https://hi.wikipedia.org/wiki/Jal",
      "https://example.com/wiki/Article",
      "not a URL",
      42,
    ], "english")).toEqual(["https://en.wikipedia.org/wiki/Climate_change"]);
  });

  it("caps the exclusion history so repeated fresh-passage requests stay bounded", () => {
    const urls = Array.from({ length: 125 }, (_, index) => `https://en.wikipedia.org/wiki/Article_${index}`);
    const normalized = normalizeExcludedWikipediaUrls(urls, "english");
    expect(normalized).toHaveLength(100);
    expect(normalized[0]).toBe("https://en.wikipedia.org/wiki/Article_25");
  });
});
