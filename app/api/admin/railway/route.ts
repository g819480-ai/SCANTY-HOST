
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getRailwayProject } from "@/lib/railway";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);

    const projectId = process.env.RAILWAY_PROJECT_ID?.trim();
    const environmentId = process.env.RAILWAY_ENVIRONMENT_ID?.trim();

    if (!process.env.RAILWAY_TOKEN?.trim()) {
      return NextResponse.json(
        { success: false, connected: false, error: "Railway API token is not configured." },
        { status: 503 }
      );
    }

    if (!projectId || !environmentId) {
      return NextResponse.json(
        { success: false, connected: false, error: "Railway project or environment settings are missing." },
        { status: 503 }
      );
    }

    const project = await getRailwayProject(projectId);

    if (!project || project.id !== projectId) {
      return NextResponse.json(
        { success: false, connected: false, error: "Railway project could not be found." },
        { status: 502 }
      );
    }

    const environments = project.environments?.edges?.map(
      (edge) => edge.node
    ) || [];

    const environment = environments.find(
      (item) => item.id === environmentId
    );

    if (!environment) {
      return NextResponse.json(
        {
          success: false,
          connected: false,
          error: "Railway environment was not found in this project."
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        connected: true,
        provider: "Railway",
        project: project.name,
        environment: environment.name,
        checkedAt: new Date().toISOString(),
        readOnly: true
      },
      {
        headers: {
          "Cache-Control": "private, no-store"
        }
      }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    if (message === "UNAUTHORIZED") {
      return NextResponse.json(
        { success: false, error: "Please sign in first." },
        { status: 401 }
      );
    }

    if (message === "FORBIDDEN") {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    console.error("Railway connection check failed:", error);

    return NextResponse.json(
      {
        success: false,
        connected: false,
        error: "Unable to verify Railway connection. Check server logs."
      },
      { status: 502 }
    );
  }
}
