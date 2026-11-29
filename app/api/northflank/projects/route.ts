import { NextResponse } from "next/server";
import { getNorthflankProject } from "@/lib/northflank";

export async function GET() {
  try {
    const project = await getNorthflankProject();

    return NextResponse.json({
      success: true,
      project: {
        id: project.id,
        uid: project.uid,
        name: project.name,
      },
    });
  } catch (error) {
    console.error("Northflank project lookup failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Northflank project lookup failed",
      },
      { status: 500 }
    );
  }
}
