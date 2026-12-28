
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const API_KEY = process.env.NEWSDATA_API_KEY;

export async function GET(request) {
  try {
    if (!API_KEY) {
      return NextResponse.json(
        { success: false, error: "NewsData API key is missing" },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(request.url);

    const query = searchParams.get("q") || "WhatsApp bot";

    const params = new URLSearchParams({
      apikey: API_KEY,
      q: query,
      country: "gh,ke,ng,za,tz",
      language: "en",
    });

    const response = await fetch(
      `https://newsdata.io/api/2/news?${params.toString()}`,
      { cache: "no-store" }
    );

    const data = await response.json();

    if (!response.ok || data.status === "error") {
      return NextResponse.json(
        {
          success: false,
          error: data.results?.message || data.message || "News API request failed",
        },
        { status: response.status || 502 }
      );
    }

    const articles = (data.results || []).map((article) => ({
      title: article.title,
      description: article.description,
      link: article.link,
      image: article.image_url,
      source: article.source_name,
      country: article.country,
      publishedAt: article.pubDate,
      category: article.category,
    }));

    return NextResponse.json({
      success: true,
      totalResults: data.totalResults || articles.length,
      articles,
      nextPage: data.nextPage || null,
    });

  } catch (error) {
    console.error("NewsData API error:", error);

    return NextResponse.json(
      { success: false, error: "Unable to fetch news" },
      { status: 500 }
    );
  }
}
