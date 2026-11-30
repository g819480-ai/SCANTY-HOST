import { NextRequest, NextResponse } from "next/server";
import { importEnzonicProject } from "@/lib/enzonic";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      installation_id,
      repo_full_name,
      branch = "main",
      project_name,
      build_command,
      install_command,
      start_command,
      output_directory,
      env_vars = {},
    } = body;

    if (!installation_id) {
      return NextResponse.json(
        { error: "installation_id is required" },
        { status: 400 }
      );
    }

    if (!repo_full_name) {
      return NextResponse.json(
        { error: "repo_full_name is required" },
        { status: 400 }
      );
    }

    if (!project_name) {
      return NextResponse.json(
        { error: "project_name is required" },
        { status: 400 }
      );
    }

    const result = await importEnzonicProject({
      installation_id,
      repo_full_name,
      branch,
      project_name,
      build_command,
      install_command,
      start_command,
      output_directory,
      env_vars,
    });

    return NextResponse.json({
      success: true,
      provider: "enzonic",
      project: result,
    });
  } catch (error) {
    console.error("Enzonic deployment error:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to deploy project",
      },
      { status: 500 }
    );
  }
}
