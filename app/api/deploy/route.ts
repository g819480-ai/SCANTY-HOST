import { NextRequest, NextResponse } from "next/server";
import { importEnzonicProject } from "@/lib/enzonic";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const {
      repo_full_name,
      branch = "main",
      project_name,
      build_command,
      install_command,
      start_command,
      output_directory,
      env_vars = {},
    } = body;

    /*
     * Keep the Enzonic installation ID on the server.
     * Do NOT send it from the browser.
     */
    const installationId =
      process.env.ENZONIC_INSTALLATION_ID;

    if (!installationId) {
      return NextResponse.json(
        {
          success: false,
          error:
            "ENZONIC_INSTALLATION_ID is missing from environment variables.",
        },
        { status: 500 }
      );
    }

    if (!repo_full_name) {
      return NextResponse.json(
        {
          success: false,
          error: "repo_full_name is required.",
        },
        { status: 400 }
      );
    }

    if (!project_name) {
      return NextResponse.json(
        {
          success: false,
          error: "project_name is required.",
        },
        { status: 400 }
      );
    }

    if (
      typeof project_name !== "string" ||
      project_name.trim().length === 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid project name.",
        },
        { status: 400 }
      );
    }

    if (project_name.trim().length > 40) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Project name must be 40 characters or fewer.",
        },
        { status: 400 }
      );
    }

    if (
      typeof repo_full_name !== "string" ||
      !repo_full_name.includes("/")
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Invalid GitHub repository format.",
        },
        { status: 400 }
      );
    }

    const cleanEnvVars =
      env_vars && typeof env_vars === "object"
        ? env_vars
        : {};

    const result = await importEnzonicProject({
      installation_id: installationId,

      repo_full_name:
        repo_full_name.trim(),

      branch:
        typeof branch === "string" &&
        branch.trim()
          ? branch.trim()
          : "main",

      project_name:
        project_name.trim(),

      build_command:
        typeof build_command === "string" &&
        build_command.trim()
          ? build_command.trim()
          : undefined,

      install_command:
        typeof install_command === "string" &&
        install_command.trim()
          ? install_command.trim()
          : "npm install --no-audit --no-fund",

      start_command:
        typeof start_command === "string" &&
        start_command.trim()
          ? start_command.trim()
          : "npm start",

      output_directory:
        typeof output_directory === "string" &&
        output_directory.trim()
          ? output_directory.trim()
          : undefined,

      env_vars: cleanEnvVars,
    });

    return NextResponse.json({
      success: true,
      provider: "enzonic",
      project: result,
    });
  } catch (error) {
    console.error(
      "Enzonic deployment error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to deploy project.",
      },
      { status: 500 }
    );
  }
}
