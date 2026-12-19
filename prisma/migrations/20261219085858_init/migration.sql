-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('SUPER_ADMIN', 'EDITOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('LOGIN_SUCCESS', 'LOGIN_FAILED', 'CREATE', 'UPDATE', 'SOFT_DELETE', 'RESTORE', 'BULK_IMPORT', 'PERMISSION_CHANGED', 'CACHE_PURGE');

-- CreateEnum
CREATE TYPE "SectionRuleType" AS ENUM ('MANDATORY', 'ELECTIVE_PICK_N');

-- CreateEnum
CREATE TYPE "PaperStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ImportBatchStatus" AS ENUM ('PENDING', 'UPLOADING_ASSETS', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "MediaAssetStatus" AS ENUM ('PENDING', 'ATTACHED', 'PURGED');

-- CreateEnum
CREATE TYPE "ExamCategory" AS ENUM ('ADMISSION', 'HSC');

-- CreateEnum
CREATE TYPE "InstitutionType" AS ENUM ('UNIVERSITY', 'CLUSTER', 'EDUCATION_BOARD', 'NATIONAL_AUTHORITY');

-- CreateEnum
CREATE TYPE "SolutionMethodType" AS ENUM ('STANDARD', 'SHORTCUT', 'ALTERNATIVE', 'CONCEPTUAL');

-- CreateEnum
CREATE TYPE "ReportIssueType" AS ENUM ('WRONG_ANSWER', 'TYPO', 'BROKEN_IMAGE', 'WRONG_CHAPTER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "AcademicGroup" AS ENUM ('SCIENCE', 'HUMANITIES', 'BUSINESS_STUDIES', 'INTERDISCIPLINARY');

-- CreateEnum
CREATE TYPE "QuestionLanguage" AS ENUM ('BN', 'EN');

-- CreateTable
CREATE TABLE "admin_users" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL DEFAULT 'VIEWER',
    "can_read" BOOLEAN NOT NULL DEFAULT true,
    "can_write" BOOLEAN NOT NULL DEFAULT false,
    "can_delete" BOOLEAN NOT NULL DEFAULT false,
    "is_suspended" BOOLEAN NOT NULL DEFAULT false,
    "session_version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_logs" (
    "id" SERIAL NOT NULL,
    "admin_user_id" INTEGER,
    "action" "AuditAction" NOT NULL,
    "target_type" TEXT,
    "target_id" INTEGER,
    "before_json" JSONB,
    "after_json" JSONB,
    "ip_address" TEXT,
    "approx_location" TEXT,
    "user_agent" TEXT,
    "device_label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_stats" (
    "date" DATE NOT NULL,
    "unique_visitors" INTEGER NOT NULL DEFAULT 0,
    "exams_completed" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_stats_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "biology_atlas_models" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "title_bn" TEXT NOT NULL,
    "title_en" TEXT NOT NULL,
    "subject_id" INTEGER NOT NULL,
    "chapter_id" INTEGER,
    "glb_url" TEXT NOT NULL,
    "thumbnail_url" TEXT,
    "file_size_mb" DECIMAL(6,2) NOT NULL,
    "license_attribution" TEXT NOT NULL,
    "hotspots_json" JSONB,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "biology_atlas_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_papers" (
    "id" SERIAL NOT NULL,
    "institution_id" INTEGER NOT NULL,
    "unit_or_group" TEXT NOT NULL,
    "session_label" TEXT NOT NULL,
    "shift_label" TEXT NOT NULL DEFAULT 'Main',
    "exam_stage" TEXT NOT NULL DEFAULT 'MAIN_MCQ',
    "target_groups" "AcademicGroup"[] DEFAULT ARRAY['SCIENCE']::"AcademicGroup"[],
    "language" "QuestionLanguage" NOT NULL DEFAULT 'BN',
    "mcq_duration_minutes" INTEGER NOT NULL,
    "total_printed_questions" INTEGER NOT NULL,
    "max_answerable_questions" INTEGER NOT NULL,
    "total_mcq_marks" DECIMAL(6,3) NOT NULL,
    "overall_pass_mark" DECIMAL(6,3),
    "second_timer_penalty" DECIMAL(6,3),
    "admitted_second_timer_penalty" DECIMAL(6,3),
    "has_written_part_skipped" BOOLEAN NOT NULL DEFAULT false,
    "source_note_bn" TEXT,
    "status" "PaperStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_papers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_section_groups" (
    "id" SERIAL NOT NULL,
    "paper_id" INTEGER NOT NULL,
    "title_bn" TEXT NOT NULL,
    "applicant_stream" "AcademicGroup",
    "rule_type" "SectionRuleType" NOT NULL DEFAULT 'MANDATORY',
    "pick_count" INTEGER,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "exam_section_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_sections" (
    "id" SERIAL NOT NULL,
    "group_id" INTEGER NOT NULL,
    "subject_id" INTEGER NOT NULL,
    "title_bn" TEXT NOT NULL,
    "question_count" INTEGER NOT NULL,
    "max_answerable_count" INTEGER,
    "marks_per_question" DECIMAL(6,3) NOT NULL DEFAULT 1.000,
    "negative_mark" DECIMAL(6,3) NOT NULL DEFAULT 0.250,
    "pass_mark" DECIMAL(6,3),
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "exam_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_batches" (
    "id" SERIAL NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "admin_user_id" INTEGER NOT NULL,
    "paper_id" INTEGER,
    "status" "ImportBatchStatus" NOT NULL DEFAULT 'PENDING',
    "total_questions" INTEGER NOT NULL DEFAULT 0,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "error_log" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" SERIAL NOT NULL,
    "sha256_hash" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "batch_id" INTEGER,
    "status" "MediaAssetStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attached_at" TIMESTAMP(3),

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "institutions" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "short_code" TEXT,
    "logo_url" TEXT,
    "name_bn" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "category" "ExamCategory" NOT NULL,
    "institution_type" "InstitutionType" NOT NULL DEFAULT 'UNIVERSITY',

    CONSTRAINT "institutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cluster_memberships" (
    "id" SERIAL NOT NULL,
    "cluster_id" INTEGER NOT NULL,
    "member_institution_id" INTEGER NOT NULL,
    "from_session" TEXT NOT NULL,
    "to_session" TEXT,

    CONSTRAINT "cluster_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_passages" (
    "id" SERIAL NOT NULL,
    "section_id" INTEGER NOT NULL,
    "title_bn" TEXT,
    "content_text" TEXT NOT NULL,
    "image_url" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "question_passages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" SERIAL NOT NULL,
    "section_id" INTEGER NOT NULL,
    "passage_id" INTEGER,
    "subject_id" INTEGER NOT NULL,
    "chapter_id" INTEGER,
    "question_no" INTEGER NOT NULL,
    "body_text" TEXT NOT NULL,
    "image_url" TEXT,
    "options_json" JSONB NOT NULL,
    "correct_key" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_solutions" (
    "id" SERIAL NOT NULL,
    "question_id" INTEGER NOT NULL,
    "method_type" "SolutionMethodType" NOT NULL DEFAULT 'STANDARD',
    "title_bn" TEXT NOT NULL,
    "content_text" TEXT NOT NULL,
    "image_url" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_solutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_revisions" (
    "id" SERIAL NOT NULL,
    "question_id" INTEGER NOT NULL,
    "prev_body_text" TEXT NOT NULL,
    "prev_correct_key" TEXT NOT NULL,
    "prev_solutions_json" JSONB,
    "edit_reason" TEXT,
    "edited_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_reports" (
    "id" SERIAL NOT NULL,
    "question_id" INTEGER NOT NULL,
    "issue_type" "ReportIssueType" NOT NULL,
    "note" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name_bn" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "applicable_groups" "AcademicGroup"[] DEFAULT ARRAY['SCIENCE']::"AcademicGroup"[],

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chapters" (
    "id" SERIAL NOT NULL,
    "subject_id" INTEGER NOT NULL,
    "name_bn" TEXT NOT NULL,
    "order_no" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "chapters_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_users_email_key" ON "admin_users"("email");

-- CreateIndex
CREATE INDEX "admin_users_role_is_suspended_idx" ON "admin_users"("role", "is_suspended");

-- CreateIndex
CREATE INDEX "admin_audit_logs_admin_user_id_created_at_idx" ON "admin_audit_logs"("admin_user_id", "created_at");

-- CreateIndex
CREATE INDEX "admin_audit_logs_target_type_target_id_idx" ON "admin_audit_logs"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "admin_audit_logs_created_at_idx" ON "admin_audit_logs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "biology_atlas_models_slug_key" ON "biology_atlas_models"("slug");

-- CreateIndex
CREATE INDEX "biology_atlas_models_subject_id_chapter_id_idx" ON "biology_atlas_models"("subject_id", "chapter_id");

-- CreateIndex
CREATE INDEX "exam_papers_institution_id_session_label_idx" ON "exam_papers"("institution_id", "session_label");

-- CreateIndex
CREATE INDEX "exam_papers_status_idx" ON "exam_papers"("status");

-- CreateIndex
CREATE INDEX "exam_papers_language_idx" ON "exam_papers"("language");

-- CreateIndex
CREATE UNIQUE INDEX "exam_papers_institution_id_unit_or_group_session_label_shif_key" ON "exam_papers"("institution_id", "unit_or_group", "session_label", "shift_label");

-- CreateIndex
CREATE INDEX "exam_section_groups_paper_id_sort_order_idx" ON "exam_section_groups"("paper_id", "sort_order");

-- CreateIndex
CREATE INDEX "exam_sections_group_id_sort_order_idx" ON "exam_sections"("group_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "import_batches_idempotency_key_key" ON "import_batches"("idempotency_key");

-- CreateIndex
CREATE INDEX "import_batches_admin_user_id_created_at_idx" ON "import_batches"("admin_user_id", "created_at");

-- CreateIndex
CREATE INDEX "import_batches_status_updated_at_idx" ON "import_batches"("status", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_sha256_hash_key" ON "media_assets"("sha256_hash");

-- CreateIndex
CREATE INDEX "media_assets_status_created_at_idx" ON "media_assets"("status", "created_at");

-- CreateIndex
CREATE INDEX "media_assets_batch_id_idx" ON "media_assets"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "institutions_slug_key" ON "institutions"("slug");

-- CreateIndex
CREATE INDEX "institutions_category_institution_type_idx" ON "institutions"("category", "institution_type");

-- CreateIndex
CREATE INDEX "cluster_memberships_member_institution_id_idx" ON "cluster_memberships"("member_institution_id");

-- CreateIndex
CREATE UNIQUE INDEX "cluster_memberships_cluster_id_member_institution_id_from_s_key" ON "cluster_memberships"("cluster_id", "member_institution_id", "from_session");

-- CreateIndex
CREATE INDEX "question_passages_section_id_sort_order_idx" ON "question_passages"("section_id", "sort_order");

-- CreateIndex
CREATE INDEX "questions_subject_id_chapter_id_idx" ON "questions"("subject_id", "chapter_id");

-- CreateIndex
CREATE INDEX "questions_passage_id_idx" ON "questions"("passage_id");

-- CreateIndex
CREATE UNIQUE INDEX "questions_section_id_question_no_key" ON "questions"("section_id", "question_no");

-- CreateIndex
CREATE INDEX "question_solutions_question_id_sort_order_idx" ON "question_solutions"("question_id", "sort_order");

-- CreateIndex
CREATE INDEX "question_revisions_question_id_edited_at_idx" ON "question_revisions"("question_id", "edited_at");

-- CreateIndex
CREATE INDEX "question_reports_status_created_at_idx" ON "question_reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "question_reports_question_id_idx" ON "question_reports"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_slug_key" ON "subjects"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "chapters_subject_id_order_no_key" ON "chapters"("subject_id", "order_no");

-- AddForeignKey
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "biology_atlas_models" ADD CONSTRAINT "biology_atlas_models_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "biology_atlas_models" ADD CONSTRAINT "biology_atlas_models_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_papers" ADD CONSTRAINT "exam_papers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_section_groups" ADD CONSTRAINT "exam_section_groups_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "exam_papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_sections" ADD CONSTRAINT "exam_sections_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "exam_section_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_sections" ADD CONSTRAINT "exam_sections_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cluster_memberships" ADD CONSTRAINT "cluster_memberships_cluster_id_fkey" FOREIGN KEY ("cluster_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cluster_memberships" ADD CONSTRAINT "cluster_memberships_member_institution_id_fkey" FOREIGN KEY ("member_institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_passages" ADD CONSTRAINT "question_passages_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "exam_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "exam_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_passage_id_fkey" FOREIGN KEY ("passage_id") REFERENCES "question_passages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_solutions" ADD CONSTRAINT "question_solutions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_revisions" ADD CONSTRAINT "question_revisions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
