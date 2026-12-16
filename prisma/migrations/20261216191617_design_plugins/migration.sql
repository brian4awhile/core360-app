-- CreateEnum
CREATE TYPE "DesignSource" AS ENUM ('SKETCHUP', 'POLYCAM', 'OTHER');

-- CreateTable
CREATE TABLE "design_file" (
    "id" UUID NOT NULL,
    "org_id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "source" "DesignSource" NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "captured_on" DATE,
    "area_sqft" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "design_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "design_file_project_id_idx" ON "design_file"("project_id");

-- AddForeignKey
ALTER TABLE "design_file" ADD CONSTRAINT "design_file_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
