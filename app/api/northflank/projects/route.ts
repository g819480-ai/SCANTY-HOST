
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  verifySessionToken,
} from "@/lib/auth";
import { listNorthflankProjects } from "@/lib/northflank";

type NorthflankProject = {
  id: string;
  uid: string;
  name: string;
  lifecycleStatus?: string;
};

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Not authenticated" },
        { status: 401 }
      );
    }

    await verifySessionToken(token);

    const result = (await listNorthflankProjects()) as {
      data?: {
        projects?: NorthflankProject[];
      };
      pagination?: {
        hasNextPage?: boolean;
      };
    };

    const projects = result.data?.projects ?? [];

    return NextResponse.json({
      success: true,
      count: projects.length,
      projects: projects.map((project) => ({
        id: project.id,
        uid: project.uid,
        name: project.name,
        lifecycleStatus: project.lifecycleStatus ?? null,
      })),
      hasNextPage: result.pagination?.hasNextPage ?? false,
    });
  } catch (error) {
    console.error("Northflank project listing failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Northflank project listing failed",
      },
      { status: 500 }
    );
  }
}
