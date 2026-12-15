# ممیزی کل پنل‌های دنا: 146 صفحهٔ پنل/ورود یا جزئیات + ۲ مسیر نمونه در درخت نقش‌ها

مبنای بررسی کد: #۱۶۵، `185cb5be9d75e8e53329ffbe8252f6b06b2a724a`. [چهار بررسی دقیق این کامیت](https://github.com/mahdimarzooghi4-debug/Dena-Edu-System/actions/runs/49523654826) موفق بوده‌اند. تغییر محدود بعد از این مبنا، صفحه‌بندی بانک سؤال مؤسسه است (همین پیش‌نویس). این گزارش به معنی گواهی امنیت/آمادگی تولید یا اجرای مرورگری تک‌تک ردیف‌ها نیست.

**نحوهٔ خواندن جدول:** مسیرها از فایل‌های Next app استخراج شده‌اند. ستون خواندن/کنترل دسترسی، ورودی مستقیم سروری و ستون رابط، کامپوننت‌های متصل صفحه‌اند. «API» مسیر تحت‌اللفظی دیده‌شده در فایل و دو لایهٔ اول اجزای رابط است؛ روش و قید آن را فایل endpoint تعیین می‌کند، و درج یک API دلیل بر حق نوشتن نیست. «ارجاع آزمون» اشارهٔ مسیر در فایل مرورگر/HTTP است، نه ادعای اجرای همهٔ عملیات آن. نبود ارجاع مستقیم، فقط نبود مدرک مستقیم در این تطبیق است. (— ممکن است ناشی از ارث‌بری layout، ساخت مسیر به صورت پویا یا نداشتن write باشد.)

## جمع‌بندی عملیاتی و موارد باز

- `/preview/*`، `/student-demo/*`، `/student/demo/*` و `/institute/demo` دادهٔ واقعی را نشان نمی‌دهند و جای پنل احراز‌شده نیستند. `/student/elite-club/*` ترکیبی از مسیر احراز‌شده و پوستهٔ اطلاع‌رسانی با فهرست اسامی محدود است؛ قالب یا دستهٔ نمایشی مساوی با خدمت آماده نیست. بررسی عضویت، مسیر آزمایشی جداگانه است. تکمیل خدمت باشگاه و گزارش قبل/بعد در شاخه‌های جداگانه بررسی می‌شوند.
- پرداخت آنلاین، بازپرداخت و اتصال بانک/درگاه در تولید از این ممیزی تأیید نشده‌اند. درخواست خدمت می‌تواند بدون پرداخت ثبت شود؛ رضایت، پرداخت و نوبت سه موضوع متفاوت‌اند. پخش واقعی ویدئو، پیامک حقیقی، تماس LiveKit، Qwen و داده‌های تهیه‌شده در سرور مقصد به راه‌اندازی و آزمون مستقل نیاز دارند.
- پنل سازمان: گزارش تخصیص دوره واقعاً محدود به سازمان است؛ نام و نمرهٔ گزارش فقط fixture بسته روی دیتابیس موقت است. سوابق ثبت‌نام سازمان جای مجوز دریافت گزارش اسمی نیست. پنل حامی گزارش آموزشیِ دارای grant ارائه می‌دهد و نام دانش‌آموز را ندارد.
- بازیابی حساب بدون مسیر امن خودکار فعال نیست. اعلان‌ها بسته به منبع رویداد و نقش محدودند؛ گزارش مالی شواهد خواندنی به معنی دریافت وجه موفق واقعی نیست.
- ضمن تست‌های نقش، بار تولید، همهٔ جزئیات UI، گوشی واقعی و Safari بررسی نشده‌اند. آزمون Chromium در عرض ۳۲۰/۳۹۰/۱۴۴۰ روی مسیرهای پرتراکم و آزمون ۳۲۰/۱۴۴۰ روی شش نقش با رکوردهای مصنوعی انجام شده است.

## نقش، عملیات مهم و شواهد پوشش

| نقش و ورودی | خواندن/نوشتن مهم و دامنه | آزمون‌های مرتبط |
|---|---|---|
| حساب و مدرس مستقل · `/account` | نشست و نقش‌های فعال؛ درخواست نقش و بررسی وضعیت؛ بازیابی مسدود؛ در زیرمسیر مدرس مستقل، کلاس و محتوا یا پرونده و نوبت فقط با مالکیت/همکاری/واگذاری معتبر. | `role-applications-db`, `login-ui-db`, `independent-educator-affiliations-db`, `course-team-communications-db`, `institute-service-orders-db` |
| مدیر دنا · `/admin` | فهرست نهاد/کاربر/دوره، بررسی نقش و همکاری، سؤال و آزمون هماهنگ، ممیزی و حریم خصوصی، تطبیق مالی، بررسی عضویت باشگاه، مجوز گزارش حامی و تخصیص دوره. پشتیبانی نیازمند اختیار اضافه است. | `role-applications-db`, `admin-benefactor-grants-db`, `organization-course-assignments-db`, `media-ingest-db`, `admin-media-operations-db`, `technical-support-db` |
| مدیر مؤسسه · `/institute` | دورهٔ تحت نظارت، تصمیم نظارت، بانک سؤال و انتشار آزمون، پرسنل/همکار/ناظر، دسترسی‌های خصوصی دانش‌آموز و گزارش ثبت‌نام، دوره، خدمت و درخواست؛ نوبت و پرونده در محدودهٔ مؤسسه. | `course-supervision-db`, `institute-supervision-portfolio-db`, `student-learning-assessment-db`, `institute-service-orders-db`, `technical-support-db`, `independent-educator-affiliations-db` |
| ارائه‌دهنده · `/provider` | دوره و همکاری مؤسسه، درخواست نظارت، وضعیت ویدئو خصوصی، تمرین و ارزیابی تحت نظارت و گزارش ثبت‌شدهٔ درآمد. دیدن مسیر یا عنوان دوره جای تأیید نظارت نیست. | `provider-collaborations-db`, `provider-approved-services-db`, `course-supervision-db`, `student-learning-assessment-db`, `media-ingest-db` |
| مدیر سازمان · `/organization` | ثبت و مشاهدهٔ دانش‌آموز همان سازمان؛ ثبت دستی، گروهی، API و پیش‌نیازهای مالکیت؛ آمار فعال‌سازی، دوره‌های تخصیص‌یافته، اعلان و تیکت. گزارش اسمیِ نمره فقط fixture. | `organization-panel-analytics-db`, `organization-course-assignments-db`, `organization-grade-report-db`, `role-applications-db`, `technical-support-db` |
| خیر و حامی · `/benefactor` | نمایش یادگیری تنها برای ثبت‌نام تأییدشدهٔ تحت حمایت؛ گزارش نام دانش‌آموز ندارد؛ تفکیک گزارش و رسید/پرداخت؛ تیکت خصوصی. | `benefactor-learning-reports-db`, `admin-benefactor-grants-db`, `technical-support-db`, `access-db` |
| دانش‌آموز · `/student` | ثبت‌نام دوره، دسترسی به ویدئو و پیشرفت، تمرین/آزمون و نتیجه، گفت‌وگو با تیم همان دوره، خدمت و رضایت، اطلاعات شخصی/تغییر شماره، باشگاه و دستیار با محدودیت فعال‌سازی. | `student-learning-assessment-db`, `course-team-communications-db`, `student-private-media-db`, `dena-ai-content-permissions-db`, `institute-service-orders-db`, `role-applications-db` |
| همکار آموزشی/مشاور · `/course-team` | گفت‌وگو و رفع اشکال براساس عضویت فعال و همان پرونده؛ فهرست عمومی مجوز نمی‌دهد. | `course-team-communications-db`, `institute-service-orders-db`, `independent-educator-affiliations-db` |
| پشتیبانی مشترک · `/support` | صاحب تیکت یا اپراتور دارای حق خاص؛ وضعیت و اولویت، پیام، صفحه‌بندی و بازگشت از همان صف. | `technical-support-db`, `technical-support-access` |

## حساب و مدرس مستقل (10 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/account/independent-educator/appointments` | `getServerAccessContext`, `getPrivateTeacherAppointments` | — | — | `institute-service-orders-db.spec` |
| `/account/independent-educator/counseling-cases` | `getServerAccessContext`, `counselingCasesEnabled`, `listOwnCounselingCases` | — | — | `institute-service-orders-db.spec` |
| `/account/independent-educator/courses/[courseId]/assessments` | `getServerAccessContext`, `getCourseLearningAssessmentsForOwner` | `LearningAssessmentAuthor` | `/api/independent-educator/courses/`, `/api/provider/courses/` | `student-learning-assessment-db.spec` |
| `/account/independent-educator/courses/[courseId]/media` | `getDb`, `courses`, `educatorInstituteAffiliations`, `independentEducatorProfiles`, `supervisionGrants`, `getServerAccessContext`, `multipartPlanningEnabled` | `MultipartPlanningForm` | `/api/independent-educator`, `/api/provider` | — |
| `/account/independent-educator/courses/[courseId]/practice` | `getServerAccessContext`, `getIndependentEducatorPractice` | `PracticeAuthor` | `/api/independent-educator/courses/`, `/api/provider/courses/` | `student-learning-assessment-db.spec` |
| `/account/independent-educator` | `getServerAccessContext`, `getIndependentEducatorWorkspace`, `getIndependentEducatorCourses`, `counselingCasesEnabled` | `IndependentEducatorWorkspace` | `/api/independent-educator/affiliations`, `/api/independent-educator/affiliations/`, `/api/independent-educator/courses`, `/api/independent-educator/courses/` | `independent-educator-affiliations-db.spec`, `institute-service-orders-db.spec` |
| `/account` | `getServerAccessContext`, `getServerIdentity`, `getActiveCourseTeamAssignments` | `DenaBrandLogo`, `SignOutButton` | `/api/auth/sign-out` | `student-learning-assessment-db.spec`, `login-ui-db.spec`, `course-team-communications-db.spec`, `role-applications-db.spec` |
| `/account/recovery/continue` | — | `DenaPublicLayout` | — | — |
| `/account/recovery` | — | `DenaAuthPage` | `/api/access/me`, `/api/access/onboard`, `/api/auth/phone-number/send-otp`, `/api/auth/phone-number/verify` | — |
| `/account/role-applications` | `getServerAccessContext` | `RoleApplicationForm` | `/api/access/role-applications` | `login-ui-db.spec` |

## مدیر دنا (26 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/admin/accounts` | — | `AdminDirectoryPage` | — | `admin-media-operations-db.spec`, `role-applications-db.spec` |
| `/admin/audit` | `getServerAccessContext`, `auditActions`, `getRecentAuditLogs` | `AdminShell` | `/api/auth/sign-out` | `role-applications-db.spec` |
| `/admin/benefactor-learning-grants` | `getDb`, `memberships`, `getServerAccessContext` | `AdminShell`, `BenefactorGrantForm` | `/api/admin/benefactor-learning-grants`, `/api/auth/sign-out` | — |
| `/admin/benefactors` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/courses` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/elite-intake` | `getServerAccessContext`, `eliteIntakeEnabled`, `listPendingEliteIntake` | `AdminShell`, `EliteDecisionForm`, `EliteIntakeAction` | `/api/admin/elite-intake/`, `/api/auth/sign-out` | `role-applications-db.spec` |
| `/admin/exams/[examId]` | `getServerAccessContext`, `examReportQuery`, `getExamReport` | `AdminShell`, `ExamReport` | `/api/admin`, `/api/auth/sign-out`, `/api/institute` | — |
| `/admin/exams/new` | `getServerAccessContext` | `AdminShell`, `ExamCreationForm` | `/api/admin/exams`, `/api/admin/question-bank`, `/api/auth/sign-out`, `/api/institute/exams`, `/api/institute/question-bank` | `role-applications-db.spec` |
| `/admin/exams` | `getServerAccessContext`, `getDenaExams` | `AdminShell`, `ExamStatusAction` | `/api/auth/sign-out` | `role-applications-db.spec` |
| `/admin/institutes` | — | `AdminDirectoryPage` | — | `admin-media-operations-db.spec`, `role-applications-db.spec` |
| `/admin/learning-assessments` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/organization-course-assignments` | `getServerAccessContext`, `listOrganizationCourseReportAssignments` | `AdminShell`, `OrganizationCourseAssignmentForm` | `/api/admin/organization-course-assignments`, `/api/auth/sign-out` | `organization-course-assignments-db.spec` |
| `/admin/organization-statistics` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/organizations` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin` | `getServerAccessContext`, `getAdminReviewOverview`, `getAdminOverview`, `eliteIntakeEnabled`, `getAdminMediaOperationsOverview` | `AdminShell` | `/api/auth/sign-out` | `role-applications-db.spec`, `admin-benefactor-grants-db.spec`, `organization-course-assignments-db.spec`, `preview.spec` |
| `/admin/practices` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/privacy-events` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/provider-collaborations` | `getServerAccessContext` | `AdminShell`, `ProviderCollaborationReviewQueue` | `/api/admin/provider-collaborations`, `/api/admin/provider-collaborations/`, `/api/auth/sign-out` | `role-applications-db.spec` |
| `/admin/providers` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/question-bank` | `getServerAccessContext`, `getDenaQuestionBank` | `AdminShell`, `DenaQuestionBankWorkspace` | `/api/admin/question-bank`, `/api/admin/question-bank/`, `/api/auth/sign-out` | `role-applications-db.spec` |
| `/admin/reports` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/role-applications` | `getServerAccessContext` | `RoleReviewQueue`, `AdminShell` | `/api/admin/role-applications`, `/api/admin/role-applications/`, `/api/auth/sign-out` | `role-applications-db.spec` |
| `/admin/service-accounting` | `getServerAccessContext`, `adminServiceOrderStatuses`, `getAdminServiceAccountingOverview`, `getAdminCallReconciliation` | `AdminShell` | `/api/auth/sign-out` | `institute-service-orders-db.spec`, `role-applications-db.spec` |
| `/admin/settings` | `getServerAccessContext` | `AdminShell` | `/api/auth/sign-out` | `role-applications-db.spec` |
| `/admin/supervision` | — | `AdminDirectoryPage` | — | `role-applications-db.spec` |
| `/admin/support` | `supportInboxOriginForTicket`, `getServerAccessContext`, `listTechnicalSupportInbox`, `supportStatuses`, `supportPriorities` | `AdminShell`, `SupportNotifications` | `/api/auth/sign-out`, `/api/support/notifications`, `/api/support/notifications/` | `technical-support-db.spec` |

## مدیر مؤسسه (37 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/institute/academic-supporters` | — | `InstituteTeamDirectoryPage` | — | `course-team-communications-db.spec`, `course-supervision-db.spec` |
| `/institute/access` | `getServerAccessContext`, `getInstituteMembershipDirectory` | — | — | `course-supervision-db.spec` |
| `/institute/assessments` | `getServerAccessContext`, `getInstituteAssessmentQueue` | — | — | `student-learning-assessment-db.spec`, `course-supervision-db.spec` |
| `/institute/collaborations` | `getServerAccessContext` | `ProviderCollaborationQueue` | `/api/institute/collaborations`, `/api/institute/collaborations/` | `course-supervision-db.spec` |
| `/institute/courses/[courseId]/assessments` | `getServerAccessContext`, `getInstituteLearningAssessments`, `getInstituteCourseDetail` | `LearningAssessmentReview` | `/api/institute/courses/` | `student-learning-assessment-db.spec` |
| `/institute/courses/[courseId]` | `getServerAccessContext`, `getInstituteCourseDetail`, `getInstituteCourseTeam` | `CourseTeamSessionPolicyControl`, `AiVideoPermissions` | `/api/institute/courses/` | `student-private-media-db.spec`, `course-team-communications-db.spec`, `course-supervision-db.spec`, `dena-ai-content-permissions-db.spec` |
| `/institute/courses/[courseId]/practice` | `getServerAccessContext`, `getInstitutePractice`, `DENA_LEARNING_CONCEPTS` | `InstitutePracticeReview` | `/api/institute/courses/` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `course-supervision-db.spec`, `preview.spec` |
| `/institute/courses` | `getServerAccessContext`, `getInstituteDashboardCourses` | — | — | `student-learning-assessment-db.spec`, `course-supervision-db.spec` |
| `/institute/demo` **فقط نمونه** | — | — | — | `course-supervision-db.spec`, `preview.spec` |
| `/institute/educators` | `getServerAccessContext` | `IndependentEducatorQueue` | `/api/institute/educators`, `/api/institute/educators/` | `independent-educator-affiliations-db.spec`, `course-supervision-db.spec` |
| `/institute/exams/[examId]/edit` | `getServerAccessContext`, `getInstituteExamEdit` | `InstituteExamEditForm` | `/api/institute/exams/` | — |
| `/institute/exams/[examId]` | `getServerAccessContext`, `examReportQuery`, `getExamReport` | `ExamReport` | `/api/admin`, `/api/institute` | — |
| `/institute/exams/national/[examId]` | `getServerAccessContext`, `getInstituteExams` | — | — | — |
| `/institute/exams/new` | `getServerAccessContext` | `ExamCreationForm` | `/api/admin/exams`, `/api/admin/question-bank`, `/api/institute/exams`, `/api/institute/question-bank` | `course-supervision-db.spec` |
| `/institute/exams` | `getServerAccessContext`, `getInstituteExams` | `ExamStatusAction` | — | `student-learning-assessment-db.spec`, `course-supervision-db.spec` |
| `/institute/instructors/[teamMemberId]` | `getServerAccessContext`, `getInstituteInstructorAssignment` | — | — | — |
| `/institute/instructors` | — | `InstituteTeamDirectoryPage` | — | `course-team-communications-db.spec`, `course-supervision-db.spec` |
| `/institute/learning` | `getInstituteEnrollmentProfile`, `getInstituteStudents`, `getServerAccessContext`, `getInstituteDashboardCourses` | — | — | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `course-supervision-db.spec` |
| `/institute/notifications` | `getServerAccessContext`, `listTechnicalSupportNotifications` | `InstituteNotificationReadControls` | `/api/support/notifications/` | `technical-support-db.spec` |
| `/institute` | `getServerAccessContext`, `getInstituteDashboardCourses`, `getInstituteDashboardTotals` | — | — | `responsive.spec`, `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `course-supervision-db.spec`, `institute-supervision-portfolio-db.spec`, `preview.spec` |
| `/institute/private-teacher-bookings` | `getServerAccessContext`, `cancelPrivateTeacher`, `getPrivateTeacherInstituteWorkspace`, `PrivateTeacherBookingError`, `schedulePrivateTeacher` | — | — | `institute-service-orders-db.spec` |
| `/institute/profile` | `getServerAccessContext`, `getInstituteProfile` | — | — | `student-learning-assessment-db.spec`, `course-supervision-db.spec` |
| `/institute/provider-contracts` | `getServerAccessContext`, `getCompensationCollaborations`, `listCompensationDrafts` | `ProviderContractForm`, `CompensationDrafts` | — | `course-supervision-db.spec` |
| `/institute/providers` | `getServerAccessContext` | `SupervisionQueue` | `/api/institute/supervision`, `/api/institute/supervision/` | `course-supervision-db.spec`, `institute-supervision-portfolio-db.spec` |
| `/institute/question-bank/[questionId]/edit` | `getServerAccessContext`, `getInstituteQuestionBank`, `getInstituteQuestionById` | `InstituteQuestionForm` | `/api/institute/question-bank`, `/api/institute/question-bank/` | — |
| `/institute/question-bank/new` | `getServerAccessContext`, `getInstituteQuestionBank` | `InstituteQuestionForm` | `/api/institute/question-bank`, `/api/institute/question-bank/` | `course-supervision-db.spec` |
| `/institute/question-bank` | `getServerAccessContext`, `getInstituteQuestionBank`, `getInstituteScopes` | — | — | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `course-supervision-db.spec` |
| `/institute/service-orders/[orderId]/counseling` | `getServerAccessContext`, `counselingCasesEnabled`, `getCounselingCaseForManager` | `CounselingAssignmentForm` | `/api/institute/service-orders/` | `institute-service-orders-db.spec` |
| `/institute/service-orders` | `listServiceRefunds`, `getServerAccessContext`, `getInstituteServiceOrders`, `instituteServiceOrderCategories`, `instituteServiceOrderPageSchema`, `instituteServiceOrderStatuses`, `formatServiceDuration`, `counselingCasesEnabled`, `counselingManagerPageScope` | `RefundRequests`, `ServiceOrderConsent`, `InstituteServiceCallManagement`, `ServiceCallFollowUpForm` | `/api/institute/service-calls/`, `/api/institute/service-orders/`, `/api/service-calls/` | `institute-service-orders-db.spec`, `course-supervision-db.spec` |
| `/institute/services/[serviceId]` | `getServiceContractOptions`, `getServerAccessContext`, `getInstituteServiceById`, `getInstituteScopes` | `ServiceProviderContractForm`, `InstituteServiceForm` | `/api/institute/services`, `/api/institute/services/` | — |
| `/institute/services/new` | `getServerAccessContext`, `getInstituteScopes` | `InstituteServiceForm` | `/api/institute/services`, `/api/institute/services/` | `course-supervision-db.spec` |
| `/institute/services` | `getServerAccessContext`, `getInstituteServices` | — | — | `course-supervision-db.spec` |
| `/institute/sessions/[sessionId]` | `getServerAccessContext`, `getInstituteSessionAssets` | — | — | — |
| `/institute/sessions` | `getServerAccessContext`, `getInstituteCourseDetail`, `getInstituteSessionAssets` | — | — | `student-private-media-db.spec`, `course-supervision-db.spec` |
| `/institute/students/enrollments/[enrollmentId]` | `getServerAccessContext`, `getInstituteEnrollmentProfile` | — | — | — |
| `/institute/students` | `getServerAccessContext`, `getInstituteCourseDetail`, `getInstituteStudents` | — | — | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `course-supervision-db.spec` |
| `/institute/support` | `getServerAccessContext`, `listRequesterTechnicalSupportTickets`, `supportStatuses` | `TicketCreateForm` | `/api/support/tickets` | `technical-support-db.spec` |

## ارائه‌دهنده (15 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/provider/assessments` | `getServerAccessContext`, `getProviderAssessmentOverview` | — | — | `student-learning-assessment-db.spec`, `course-supervision-db.spec` |
| `/provider/collaborations/[collaborationId]` | `getServerAccessContext`, `getProviderCollaborations` | — | — | `provider-collaborations-db.spec` |
| `/provider/collaborations` | `getServerAccessContext`, `getProviderCollaborations` | `ProviderCollaborationWorkspace` | `/api/provider/collaborations`, `/api/provider/collaborations/` | `provider-collaborations-db.spec`, `course-supervision-db.spec` |
| `/provider/courses/[courseId]/assessments` | `getServerAccessContext`, `getCourseLearningAssessmentsForOwner`, `getProviderCourseDetail` | `LearningAssessmentAuthor` | `/api/provider/courses/` | `student-learning-assessment-db.spec` |
| `/provider/courses/[courseId]/media` | `getDb`, `courses`, `supervisionGrants`, `getServerAccessContext`, `ingestAvailable`, `multipartPlanningEnabled` | `MediaIngestForm`, `MultipartPlanningForm` | `/api/provider`, `/api/provider/courses/` | `media-ingest-db.spec`, `course-supervision-db.spec` |
| `/provider/courses/[courseId]` | `getServerAccessContext`, `getProviderCourseDetail` | — | — | `course-supervision-db.spec` |
| `/provider/courses/[courseId]/practice` | `getServerAccessContext`, `getProviderPractice` | `PracticeAuthor` | `/api/provider/courses/` | `student-private-media-db.spec`, `course-supervision-db.spec`, `preview.spec` |
| `/provider/courses` | `getServerAccessContext`, `getProviderDashboardCourses` | — | — | `student-learning-assessment-db.spec`, `course-supervision-db.spec` |
| `/provider/learning` | `getServerAccessContext`, `getProviderDashboardCourses` | — | — | `student-learning-assessment-db.spec`, `course-supervision-db.spec` |
| `/provider/notifications` | `requireProviderAccess`, `getProviderCollaborationEvents` | `SupportNotifications` | `/api/support/notifications`, `/api/support/notifications/` | `course-supervision-db.spec` |
| `/provider` | `getServerAccessContext`, `getProviderProfile`, `getProviderMetrics`, `getProviderDashboardCourses`, `getProviderCollaborations` | — | — | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `provider-collaborations-db.spec`, `provider-approved-services-db.spec`, `course-supervision-db.spec`, `preview.spec`, `dena-ai-content-permissions-db.spec` |
| `/provider/profile` | `getProviderContact`, `getProviderProfile`, `requireProviderAccess`, `getLatestProviderCollaboration` | `ProviderContactForm`, `ProviderSetupProgress` | — | `student-learning-assessment-db.spec`, `course-supervision-db.spec` |
| `/provider/revenue` | `getProviderRevenue`, `listCompensationDrafts`, `requireProviderAccess` | `ProviderRevenueReport`, `CompensationDrafts` | — | `course-supervision-db.spec` |
| `/provider/services` | `requireProviderAccess`, `getProviderApprovedInstitutes`, `getProviderContact`, `getProviderDashboardCourses` | — | — | `provider-approved-services-db.spec`, `course-supervision-db.spec` |
| `/provider/supervision` | `getProviderCollaborations`, `getProviderProfile`, `getServerAccessContext` | `CourseSupervisionRequest` | `/api/provider/courses`, `/api/provider/courses/` | `course-supervision-db.spec` |

## مدیر سازمان (14 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/organization/access` | `requireOrganizationAccess`, `getOrganizationPanelSnapshot` | — | — | `organization-panel-analytics-db.spec` |
| `/organization/growth` | `getServerAccessContext`, `getOrganizationPanelSnapshot`, `getOrganizationScopes` | `OrganizationPanelAnalytics` | — | `organization-panel-analytics-db.spec`, `role-applications-db.spec` |
| `/organization/notifications` | `getServerAccessContext`, `getOrganizationPanelSnapshot`, `getOrganizationScopes` | `OrganizationPanelAnalytics` | — | `organization-panel-analytics-db.spec`, `role-applications-db.spec` |
| `/organization` | `getServerAccessContext`, `getOrganizationPanelSnapshot`, `getOrganizationScopes` | — | — | `organization-panel-analytics-db.spec`, `role-applications-db.spec`, `preview.spec` |
| `/organization/profile` | `getDb`, `requireOrganizationAccess` | — | — | `organization-panel-analytics-db.spec` |
| `/organization/reports/course` | `getOrganizationGradeFixtureReport`, `organizationGradePilotEnabled`, `requireOrganizationAccess`, `getOrganizationAssignedCourseTitles` | — | — | `organization-grade-report-db.spec`, `organization-course-assignments-db.spec` |
| `/organization/reports/growth` | `getServerAccessContext`, `getOrganizationPanelSnapshot`, `getOrganizationScopes` | `OrganizationPanelAnalytics` | — | — |
| `/organization/reports` | `getServerAccessContext`, `getOrganizationPanelSnapshot`, `getOrganizationScopes` | `OrganizationPanelAnalytics` | — | `organization-panel-analytics-db.spec`, `role-applications-db.spec` |
| `/organization/students/[studentId]` | `getDb`, `organizationStudents`, `user`, `requireOrganizationAccess` | — | — | — |
| `/organization/students` | `organizationGradePilotEnabled`, `getServerAccessContext`, `listOrganizationStudents`, `getOrganizationScopes` | `OrganizationStudentWorkspace` | `/api/organization/api-keys`, `/api/organization/api-keys/`, `/api/organization/students`, `/api/organization/students/`, `/api/organization/students/import`, `/api/v1/organization/students` | `organization-panel-analytics-db.spec`, `role-applications-db.spec` |
| `/organization/students/registration/[method]` | `organizationGradePilotEnabled`, `requireOrganizationAccess` | `OrganizationStudentWorkspace` | `/api/organization/api-keys`, `/api/organization/api-keys/`, `/api/organization/students`, `/api/organization/students/`, `/api/organization/students/import`, `/api/v1/organization/students` | — |
| `/organization/support/[ticketId]` | `getServerAccessContext`, `readTechnicalSupportTicket`, `listSupportTicketAttachments`, `supportAttachmentUploadAvailable` | `SupportThreadHistoryLinks`, `TicketReplyForm`, `TicketOperationsForm`, `TicketAttachments` | `/api/admin/support/tickets/`, `/api/support/tickets/` | — |
| `/organization/support/new` | `requireOrganizationAccess` | `TicketCreateForm` | `/api/support/tickets` | — |
| `/organization/support` | `getServerAccessContext`, `listRequesterTechnicalSupportTickets` | `SupportNotifications` | `/api/support/notifications`, `/api/support/notifications/` | — |

## خیر و حامی (14 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/benefactor/access` | `requireBenefactorAccess` | `BenefactorPageHeader` | — | `role-applications-db.spec` |
| `/benefactor/growth` | — | `BenefactorLearningReport` | — | `role-applications-db.spec`, `benefactor-learning-reports-db.spec` |
| `/benefactor/notifications` | `requireBenefactorAccess` | `BenefactorPageHeader`, `SupportNotifications` | `/api/support/notifications`, `/api/support/notifications/` | `role-applications-db.spec` |
| `/benefactor` | `getServerAccessContext`, `getBenefactorScopes` | — | — | `responsive.spec`, `role-applications-db.spec`, `preview.spec` |
| `/benefactor/profile` | `getDb`, `requireBenefactorAccess` | — | — | `role-applications-db.spec` |
| `/benefactor/reports/course` | — | `BenefactorLearningReport` | — | `role-applications-db.spec` |
| `/benefactor/reports/growth` | — | `BenefactorLearningReport` | — | `role-applications-db.spec`, `benefactor-learning-reports-db.spec` |
| `/benefactor/reports` | `requireBenefactorAccess` | `BenefactorPageHeader` | — | `role-applications-db.spec`, `benefactor-learning-reports-db.spec` |
| `/benefactor/reports/student` | — | `BenefactorLearningReport` | — | `role-applications-db.spec`, `benefactor-learning-reports-db.spec` |
| `/benefactor/students/learning` | `getBenefactorLearning`, `getBenefactorAssessments`, `getBenefactorVideoActivity`, `requireBenefactorAccess` | `BenefactorPageHeader` | — | `benefactor-learning-reports-db.spec` |
| `/benefactor/students` | `getBenefactorLearning`, `getServerAccessContext`, `getBenefactorScopes` | `BenefactorPageHeader` | — | `role-applications-db.spec` |
| `/benefactor/support/[ticketId]` | `getServerAccessContext`, `readTechnicalSupportTicket`, `listSupportTicketAttachments`, `supportAttachmentUploadAvailable` | `SupportThreadHistoryLinks`, `TicketReplyForm`, `TicketOperationsForm`, `TicketAttachments` | `/api/admin/support/tickets/`, `/api/support/tickets/` | — |
| `/benefactor/support/new` | `requireBenefactorAccess` | `TicketCreateForm` | `/api/support/tickets` | — |
| `/benefactor/support` | `getServerAccessContext`, `listRequesterTechnicalSupportTickets` | `SupportNotifications` | `/api/support/notifications`, `/api/support/notifications/` | — |

## دانش‌آموز (27 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/student/ai-tutor` | `getServerAccessContext`, `listStudentCatalog`, `readCatalogQuery`, `listStudentTutorTopics`, `listStudentTutorVideoGuidanceConceptIds`, `listStudentTutorVideoHelpfulConceptIds` | `StudentShell`, `AiTutorChat` | `/api/student/ai-tutor`, `/api/student/ai-tutor/practice`, `/api/student/ai-tutor/profile`, `/api/student/ai-tutor/video-feedback`, `/api/student/courses/` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `dena-ai-content-permissions-db.spec` |
| `/student/assessments` | `getServerAccessContext`, `getStudentProgressOverview`, `getStudentDashboardCourses`, `getStudentLearningAssessments`, `getStudentExamCatalog` | `StudentShell`, `LearningAssessmentCard`, `StudentExamCard` | `/api/student/courses/` | `student-learning-assessment-db.spec`, `student-private-media-db.spec` |
| `/student/courses/[courseId]/conversations` | `getServerAccessContext`, `getStudentCourseConversationList`, `getStudentCourseConversationCourseTitle` | `StudentShell` | — | `course-team-communications-db.spec` |
| `/student/courses/[courseId]` | `getServerAccessContext`, `getStudentCourseDetail`, `getStudentCourseTeam`, `getStudentCourseVideoSummary`, `getStudentPractice`, `hasStudentEntitlement` | `CourseDetailAction`, `StudentShell` | `/api/student/courses/` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `course-team-communications-db.spec`, `preview.spec` |
| `/student/courses/[courseId]/team/[teamMemberId]/conversation` | `getServerAccessContext`, `getStudentCourseConversation`, `getStudentCourseConversationCourseTitle` | `CourseConversationComposer`, `StudentShell` | `/api/student/courses/` | `course-team-communications-db.spec` |
| `/student/courses/[courseId]/team/[teamMemberId]` | `getServerAccessContext`, `getStudentCourseTeamMember`, `getStudentProblemSolving` | `StudentShell` | — | — |
| `/student/courses/[courseId]/team/[teamMemberId]/problem-solving/request` | `getServerAccessContext`, `getStudentCourseTeamMember`, `getStudentProblemSolving` | `ProblemSolvingRequestForm`, `StudentShell` | `/api/student/courses/` | — |
| `/student/courses/[courseId]/team/[teamMemberId]/problem-solving/sessions/[sessionId]` | `getServerAccessContext`, `getStudentProblemSolvingSession` | `StudentShell` | — | — |
| `/student/courses/[courseId]/watch` | `getServerAccessContext`, `hasStudentEntitlement`, `configuredPrivateMediaOrigin`, `getStudentVideoProgress`, `getStudentPractice`, `getStudentCourseDetail`, `getStudentCourseTeam` | `StudentShell`, `VideoProgress`, `StudentCoursePractice` | `/api/student/courses/` | `student-private-media-db.spec` |
| `/student/courses` | `getServerAccessContext`, `getStudentProgressOverview` | `FreeCourses`, `StudentShell` | `/api/student/courses`, `/api/student/courses/` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `media-ingest-db.spec` |
| `/student/demo/[[...section]]` **فقط نمونه** | `isStudentDemoEnabled` | `StudentShell`, `DemoWorkspace` | `/api/student/demo`, `/api/student/demo/actions` | — |
| `/student/elite-club/[...section]` | `eliteIntakeEnabled`, `getOwnEliteIntake`, `getServerAccessContext` | `StudentShell` | — | — |
| `/student/elite-club` | `eliteIntakeEnabled`, `getOwnEliteIntake`, `getServerAccessContext` | `StudentShell`, `EliteIntakeAction` | `/api/student/elite-intake` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `role-applications-db.spec` |
| `/student/exams/[examId]/attempt/[attemptId]` | `getServerAccessContext`, `ExamManagementError`, `getStudentExamAttempt` | `StudentExamAttempt`, `StudentShell` | `/api/student/exams/` | `student-learning-assessment-db.spec` |
| `/student/exams/[examId]` | `getServerAccessContext`, `getStudentExamCatalog` | `StudentExamStartAction`, `StudentShell` | `/api/student/exams/` | `student-learning-assessment-db.spec` |
| `/student/growth` | `getServerAccessContext`, `getStudentAssessmentGrowth`, `getStudentProgressOverview`, `getStudentExamCatalog` | `StudentShell` | — | `student-learning-assessment-db.spec`, `student-private-media-db.spec` |
| `/student/notifications` | `getServerAccessContext` | `StudentShell`, `SupportNotifications` | `/api/support/notifications`, `/api/support/notifications/` | `student-private-media-db.spec` |
| `/student` | `getServerAccessContext`, `getStudentProgressOverview`, `nextStudentCourseAction`, `getStudentExamCatalog`, `getStudentProfile` | `StudentShell` | — | `responsive.spec`, `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `role-applications-db.spec`, `benefactor-learning-reports-db.spec`, `preview.spec` |
| `/student/privacy` | `getStudentProfile`, `getServerAccessContext`, `countStudentVideoNotes` | `PrivateNotesCleanup`, `StudentShell` | `/api/student/private-notes` | `phone-otp-db.spec`, `student-private-media-db.spec`, `preview.spec` |
| `/student/profile` | `getServerAccessContext`, `getStudentProfile` | `StudentShell` | — | `phone-otp-db.spec`, `student-private-media-db.spec` |
| `/student/profile/phone-change` | `getServerAccessContext`, `getStudentProfile` | `StudentShell`, `StudentPhoneChangeForm` | `/api/student/profile/phone-change/request`, `/api/student/profile/phone-change/verify` | `phone-otp-db.spec`, `student-private-media-db.spec` |
| `/student/progress` | `getServerAccessContext`, `getStudentProgressOverview`, `nextStudentCourseAction` | `StudentShell` | — | `student-private-media-db.spec`, `preview.spec` |
| `/student/services/[serviceId]` | `getServerAccessContext`, `getStudentServiceCatalog`, `getLatestStudentServiceOrder` | `StudentShell`, `ServiceOrderAction` | `/api/student/services/`, `/api/student/services/orders/` | — |
| `/student/services/orders/[orderId]/consent` | `getServerAccessContext`, `getStudentServiceOrder` | `StudentShell` | — | — |
| `/student/services/orders/[orderId]` | `getStudentPrivateTeacherAppointment`, `getServerAccessContext`, `getStudentServiceOrder`, `formatServiceDuration` | `StudentShell`, `ServiceOrderAction` | `/api/student/services/`, `/api/student/services/orders/` | — |
| `/student/services/orders` | `listServiceRefunds`, `formatServiceDuration`, `getServerAccessContext`, `getStudentServiceOrders` | `RefundRequests`, `RefundRequestForm`, `ServiceOrderAction`, `LiveKitCallRoom`, `StudentShell` | `/api/institute/service-calls/`, `/api/service-calls/`, `/api/student/service-calls/`, `/api/student/services/`, `/api/student/services/orders/` | `institute-service-orders-db.spec` |
| `/student/services` | `getServerAccessContext`, `getStudentServiceCatalog`, `getStudentServiceOrders` | `StudentShell`, `ServiceOrderAction` | `/api/student/services/`, `/api/student/services/orders/` | `institute-service-orders-db.spec` |

## همکار آموزشی/مشاور (3 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/course-team/[teamMemberId]/conversations/[conversationId]` | `getServerIdentity`, `getCourseTeamConversation` | `CourseTeamReplyComposer` | `/api/course-team/assignments/` | — |
| `/course-team/[teamMemberId]/problem-solving` | `getServerIdentity`, `getSupporterProblemSolving` | `ProblemRequestActions`, `ProblemSessionActions` | `/api/course-team/assignments/` | `course-team-communications-db.spec` |
| `/course-team` | `getServerIdentity`, `getActiveCourseTeamAssignments`, `getCourseTeamInbox` | — | — | `course-team-communications-db.spec` |

## پشتیبانی مشترک (2 مسیر)

| صفحه | خواندن/کنترل سرور | جزء رابط | API قابل ردیابی | ارجاع مستقیم آزمون |
|---|---|---|---|---|
| `/support/[ticketId]` | `canonicalSupportOrigin`, `getServerAccessContext`, `readTechnicalSupportTicket`, `listSupportTicketAttachments`, `supportAttachmentUploadAvailable` | `StudentShell`, `AdminShell`, `InstituteShell`, `SupportThreadHistoryLinks`, `TicketReplyForm`, `TicketOperationsForm`, `TicketAttachments` | `/api/admin/support/tickets/`, `/api/auth/sign-out`, `/api/support/tickets/` | — |
| `/support` | `getServerAccessContext`, `listRequesterTechnicalSupportTickets` | `TicketCreateForm`, `SupportNotifications`, `StudentShell`, `DenaPublicLayout` | `/api/support/notifications`, `/api/support/notifications/`, `/api/support/tickets` | `login.spec`, `responsive.spec`, `student-demo.spec`, `technical-support-db.spec`, `preview.spec` |

## نقاط ورودی API نقش‌ها

روش‌های جدول از export فایل route استخراج شده‌اند. نوشتن بدون نشست و بررسی دامنه یا مجوز قابل ادعا نیست؛ تست‌های HTTP/مرورگر مربوط به هر قرارداد در جدول بالاتر آمده‌اند.

| مسیر API | روش‌ها | ورودی سروری | ارجاع مستقیم آزمون |
|---|---|---|---|
| `/api/access/me` | GET | `getServerAccessContext` | `student-learning-assessment-db.spec`, `phone-otp-db.spec`, `login-ui-db.spec`, `access-db.spec`, `role-applications-db.spec` |
| `/api/access/onboard` | POST | `getDb`, `memberships`, `user` | `phone-otp-db.spec` |
| `/api/access/role-applications` | GET, POST | `getDb`, `roleApplicationEvents`, `roleApplications`, `user`, `newRoleApplication`, `validSameOrigin` | `role-applications-db.spec` |
| `/api/auth/[...all]` | GET, POST | — | — |
| `/api/independent-educator/affiliations/[affiliationId]` | DELETE | `getServerAccessContext`, `validSameOrigin`, `EducatorAffiliationError`, `withdrawEducatorAffiliation` | — |
| `/api/independent-educator/affiliations` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createEducatorAffiliationInput`, `createEducatorAffiliation`, `EducatorAffiliationError`, `getIndependentEducatorWorkspace` | `independent-educator-affiliations-db.spec` |
| `/api/independent-educator/courses/[courseId]/assessments` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createCourseLearningAssessment`, `getCourseLearningAssessmentsForOwner`, `LearningAssessmentUnavailable`, `newLearningAssessment` | `student-learning-assessment-db.spec` |
| `/api/independent-educator/courses/[courseId]/ingest/[uploadId]` | PUT | `getServerAccessContext`, `validSameOrigin`, `receiveQuarantinedUpload` | — |
| `/api/independent-educator/courses/[courseId]/ingest` | POST | `getServerAccessContext`, `validSameOrigin`, `ingestAvailable`, `IngestError`, `MAX_PILOT_UPLOAD_BYTES`, `reserveIngest` | `independent-educator-affiliations-db.spec` |
| `/api/independent-educator/courses/[courseId]/multipart-plans/[uploadId]/cancel` | POST | `getServerAccessContext`, `validSameOrigin`, `IngestError`, `cancelOwnMultipartPlan`, `multipartPlanningEnabled` | — |
| `/api/independent-educator/courses/[courseId]/multipart-plans` | POST, GET | `getServerAccessContext`, `validSameOrigin`, `IngestError`, `MIN_MULTIPART_BYTES`, `listOwnMultipartPlans`, `multipartPlanningEnabled`, `reserveMultipartPlan`, `MAX_MULTIPART_BYTES` | — |
| `/api/independent-educator/courses/[courseId]/practice` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createIndependentEducatorPractice`, `getIndependentEducatorPractice`, `newPracticeQuestion`, `PracticeUnavailable` | `student-learning-assessment-db.spec` |
| `/api/independent-educator/courses/[courseId]/publication` | POST | `getServerAccessContext`, `validSameOrigin`, `configuredPrivateMediaOrigin`, `IndependentEducatorPublicationError`, `publishIndependentEducatorCourse` | `student-learning-assessment-db.spec` |
| `/api/independent-educator/courses` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `newIndependentEducatorCourse`, `createIndependentEducatorCourse`, `getIndependentEducatorCourses`, `IndependentEducatorCourseError` | `independent-educator-affiliations-db.spec` |
| `/api/admin/audit` | GET | `getServerAccessContext`, `getRecentAuditLogs` | `role-applications-db.spec` |
| `/api/admin/benefactor-learning-grants` | POST | `getDb`, `memberships`, `getServerAccessContext`, `validSameOrigin` | — |
| `/api/admin/elite-intake/[applicationId]/decision` | POST | `getServerAccessContext`, `validSameOrigin`, `eliteIntakeEnabled`, `EliteIntakeError`, `decideEliteMembership` | `role-applications-db.spec` |
| `/api/admin/elite-intake/[applicationId]/review` | POST | `getServerAccessContext`, `validSameOrigin`, `eliteIntakeEnabled`, `EliteIntakeError`, `reviewEliteIntake` | `role-applications-db.spec` |
| `/api/admin/exams/[examId]/report.csv` | GET | `getServerAccessContext`, `examReportQuery`, `getExamReport`, `examAttemptsCsv` | — |
| `/api/admin/exams/[examId]` | PATCH | `getServerAccessContext`, `validSameOrigin`, `changeExamStatus`, `examStatusInput`, `ExamManagementError` | — |
| `/api/admin/exams` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createDenaExam`, `denaExamInput`, `ExamManagementError`, `getDenaExams` | — |
| `/api/admin/media-operations` | GET | `getServerAccessContext`, `getAdminMediaOperationsOverview` | `admin-media-operations-db.spec` |
| `/api/admin/organization-course-assignments` | POST | `getServerAccessContext`, `validSameOrigin`, `changeOrganizationCourseReportAssignment` | `organization-course-assignments-db.spec` |
| `/api/admin/overview` | GET | `getServerAccessContext`, `getAdminOverview` | `role-applications-db.spec`, `admin-overview-access.spec` |
| `/api/admin/provider-collaborations/[collaborationId]/decision` | POST | `getServerAccessContext`, `validSameOrigin`, `collaborationDecisionInput`, `CollaborationWorkflowError`, `decideDenaCollaboration` | — |
| `/api/admin/provider-collaborations` | GET | `getServerAccessContext`, `getDenaCollaborationQueue` | — |
| `/api/admin/question-bank/[questionId]` | PATCH | `getServerAccessContext`, `validSameOrigin`, `denaQuestionInput`, `DenaQuestionBankError`, `updateDenaQuestion` | — |
| `/api/admin/question-bank` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createDenaQuestion`, `denaQuestionInput`, `DenaQuestionBankError`, `getDenaQuestionBank` | — |
| `/api/admin/role-applications/[requestId]/decision` | POST | `getServerAccessContext`, `roleApplicationDecision`, `validSameOrigin`, `ReviewRoleError`, `reviewRoleApplication` | `role-applications-db.spec` |
| `/api/admin/role-applications` | GET | `getDb`, `roleApplications`, `getServerAccessContext` | `role-applications-db.spec` |
| `/api/admin/support/tickets/[ticketId]` | PATCH | `getServerAccessContext`, `validSameOrigin`, `readRequestTextAtMost`, `RequestBodyLimitError`, `updateTechnicalSupportTicket`, `updateTechnicalSupportTicketByOperator` | `technical-support-db.spec` |
| `/api/admin/support/tickets` | GET | `getServerAccessContext`, `listTechnicalSupportInbox` | `technical-support-db.spec`, `technical-support-access.spec` |
| `/api/institute/collaborations/[collaborationId]/decision` | POST | `getServerAccessContext`, `validSameOrigin`, `collaborationDecisionInput`, `CollaborationWorkflowError`, `decideInstituteCollaboration` | `provider-collaborations-db.spec` |
| `/api/institute/collaborations` | GET | `getServerAccessContext`, `getInstituteCollaborations` | — |
| `/api/institute/courses/[courseId]/ai-permissions` | GET, POST | `getDb`, `courses`, `denaAiContentPermissionEvents`, `denaAiTranscriptionJobs`, `denaAiVideoTranscriptChunks`, `memberships`, `privateMediaAssets`, `getServerAccessContext`, `validSameOrigin` | `dena-ai-content-permissions-db.spec` |
| `/api/institute/courses/[courseId]/ai-transcripts` | GET, POST | `readAuthorizedInstituteVideoSource`, `prepareVideoTranscript`, `getDb`, `courses`, `denaAiContentPermissionEvents`, `denaAiTranscriptionJobs`, `denaAiVideoTranscriptChunks`, `memberships`, `privateMediaAssets`, `studentAiTutorVideoFeedback`, `getServerAccessContext`, `learningConceptIdSchema`, `validSameOrigin` | `dena-ai-content-permissions-db.spec` |
| `/api/institute/courses/[courseId]/assessments/[assessmentId]` | POST | `getServerAccessContext`, `validSameOrigin`, `decideInstituteLearningAssessment`, `getInstituteLearningAssessments`, `LearningAssessmentUnavailable`, `learningAssessmentDecision` | `student-learning-assessment-db.spec` |
| `/api/institute/courses/[courseId]/assessments` | GET | `getServerAccessContext`, `getInstituteLearningAssessments` | `student-learning-assessment-db.spec` |
| `/api/institute/courses/[courseId]/overview` | GET | `getServerAccessContext`, `getInstituteCourseDetail` | `student-private-media-db.spec`, `course-supervision-db.spec` |
| `/api/institute/courses/[courseId]/practice` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `decideInstitutePractice`, `getInstitutePractice`, `practiceReviewDecision`, `PracticeUnavailable` | `student-learning-assessment-db.spec`, `student-private-media-db.spec` |
| `/api/institute/courses/[courseId]/team/[teamMemberId]` | DELETE, PATCH | `getServerAccessContext`, `validSameOrigin`, `courseTeamSessionRequestPolicyInput`, `deactivateInstituteCourseTeamMember`, `setInstituteCourseTeamSessionRequestPolicy` | `course-team-communications-db.spec` |
| `/api/institute/courses/[courseId]/team` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `assignInstituteCourseTeamMember`, `courseTeamAssignmentInput`, `getInstituteCourseTeam` | `course-team-communications-db.spec` |
| `/api/institute/educators/[affiliationId]/decision` | POST | `getServerAccessContext`, `validSameOrigin`, `educatorAffiliationDecisionInput`, `decideEducatorAffiliation`, `EducatorAffiliationError` | `student-learning-assessment-db.spec`, `independent-educator-affiliations-db.spec` |
| `/api/institute/educators` | GET | `getServerAccessContext`, `getInstituteEducatorAffiliations` | `independent-educator-affiliations-db.spec` |
| `/api/institute/exams/[examId]/report.csv` | GET | `getServerAccessContext`, `examReportQuery`, `getExamReport`, `examAttemptsCsv` | — |
| `/api/institute/exams/[examId]` | PATCH, PUT | `getServerAccessContext`, `validSameOrigin`, `changeExamStatus`, `examStatusInput`, `ExamManagementError`, `instituteExamInput`, `updateInstituteExam` | — |
| `/api/institute/exams` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createInstituteExam`, `ExamManagementError`, `getInstituteExams`, `instituteExamInput` | `student-learning-assessment-db.spec` |
| `/api/institute/question-bank/[questionId]` | PATCH, DELETE | `getServerAccessContext`, `validSameOrigin`, `InstituteQuestionBankError`, `instituteQuestionInput`, `updateInstituteQuestion`, `deleteInstituteQuestion` | — |
| `/api/institute/question-bank` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createInstituteQuestion`, `getInstituteQuestionBank`, `InstituteQuestionBankError`, `instituteQuestionInput`, `getInstituteScopes` | `student-learning-assessment-db.spec` |
| `/api/institute/service-calls/[callId]/follow-up` | POST | `getServerAccessContext`, `validSameOrigin`, `InstituteServiceCallError`, `publishInstituteServiceCallFollowUp` | `institute-service-orders-db.spec` |
| `/api/institute/service-calls/[callId]` | POST | `getServerAccessContext`, `validSameOrigin`, `cancelInstituteServiceCall`, `endInstituteServiceCall`, `InstituteServiceCallError`, `recordInstituteServiceCallNoShow`, `startInstituteServiceCall` | `institute-service-orders-db.spec` |
| `/api/institute/service-orders/[orderId]/calls` | POST | `getServerAccessContext`, `validSameOrigin`, `InstituteServiceCallError`, `scheduleInstituteServiceCall` | `institute-service-orders-db.spec` |
| `/api/institute/service-orders/[orderId]/consent` | POST | `getServerAccessContext`, `validSameOrigin`, `confirmInstituteServiceOrderGuardianConsent`, `InstituteServiceOrderError` | `institute-service-orders-db.spec` |
| `/api/institute/service-orders/[orderId]/counseling-assignment` | POST | `getServerAccessContext`, `validSameOrigin`, `readRequestTextAtMost`, `RequestBodyLimitError`, `changeCounselingCase`, `changeCounselingCaseAssignment`, `counselingCasesEnabled`, `CounselingCaseError` | `institute-service-orders-db.spec` |
| `/api/institute/service-orders` | GET | `getServerAccessContext`, `getInstituteServiceOrders` | `institute-service-orders-db.spec` |
| `/api/institute/services/[serviceId]` | PATCH | `getServerAccessContext`, `validSameOrigin`, `InstituteServiceError`, `instituteServiceUpdateInput`, `updateInstituteService` | — |
| `/api/institute/services` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createInstituteService`, `getInstituteServices`, `instituteServiceCreateInput`, `InstituteServiceError` | — |
| `/api/institute/supervision/[courseId]/decision` | POST | `getServerAccessContext`, `validSameOrigin`, `supervisionDecision`, `CourseWorkflowError`, `decideCourseSupervision` | `student-private-media-db.spec`, `course-supervision-db.spec` |
| `/api/institute/supervision` | GET | `getDb`, `memberships`, `getServerAccessContext` | `course-supervision-db.spec`, `institute-supervision-portfolio-db.spec` |
| `/api/provider/collaborations/[collaborationId]` | DELETE | `getServerAccessContext`, `validSameOrigin`, `CollaborationWorkflowError`, `withdrawProviderCollaboration` | `provider-collaborations-db.spec` |
| `/api/provider/collaborations` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createProviderCollaborationInput`, `CollaborationWorkflowError`, `createProviderCollaboration`, `getProviderCollaborations` | `provider-collaborations-db.spec` |
| `/api/provider/courses/[courseId]/assessments` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createCourseLearningAssessment`, `getCourseLearningAssessmentsForOwner`, `LearningAssessmentUnavailable`, `newLearningAssessment` | `student-learning-assessment-db.spec` |
| `/api/provider/courses/[courseId]/ingest/[uploadId]` | PUT | `getServerAccessContext`, `validSameOrigin`, `receiveQuarantinedUpload` | — |
| `/api/provider/courses/[courseId]/ingest` | GET, POST | `getDb`, `courses`, `mediaIngests`, `getServerAccessContext`, `isVerifiedProviderCourse`, `validSameOrigin`, `ingestAvailable`, `IngestError`, `MAX_PILOT_UPLOAD_BYTES`, `reserveIngest` | — |
| `/api/provider/courses/[courseId]/media-ingest/[uploadId]` | PUT | `getServerAccessContext`, `validSameOrigin`, `receiveQuarantinedUpload` | — |
| `/api/provider/courses/[courseId]/media-ingest` | GET, POST | `getDb`, `courses`, `mediaIngests`, `memberships`, `getServerAccessContext`, `isVerifiedProviderCourse`, `validSameOrigin`, `ingestAvailable`, `IngestError`, `MAX_PILOT_UPLOAD_BYTES`, `reserveIngest` | `media-ingest-db.spec` |
| `/api/provider/courses/[courseId]/multipart-plans/[uploadId]/cancel` | POST | `getServerAccessContext`, `validSameOrigin`, `IngestError`, `cancelOwnMultipartPlan`, `multipartPlanningEnabled` | `media-ingest-db.spec` |
| `/api/provider/courses/[courseId]/multipart-plans` | POST, GET | `getServerAccessContext`, `validSameOrigin`, `IngestError`, `MIN_MULTIPART_BYTES`, `listOwnMultipartPlans`, `multipartPlanningEnabled`, `reserveMultipartPlan`, `MAX_MULTIPART_BYTES` | `media-ingest-db.spec` |
| `/api/provider/courses/[courseId]/overview` | GET | `getServerAccessContext`, `getProviderCourseDetail` | `course-supervision-db.spec` |
| `/api/provider/courses/[courseId]/practice` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createProviderPractice`, `getProviderPractice`, `newPracticeQuestion`, `PracticeUnavailable` | `student-private-media-db.spec` |
| `/api/provider/courses/[courseId]/publication` | POST | `getDb`, `coursePracticeQuestions`, `courses`, `memberships`, `privateMediaAssets`, `supervisionGrants`, `getServerAccessContext`, `isVerifiedProviderCourse`, `validSameOrigin`, `configuredPrivateMediaOrigin` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `media-ingest-db.spec` |
| `/api/provider/courses` | GET, POST | `getDb`, `courses`, `supervisionGrants`, `getServerAccessContext`, `validSameOrigin`, `newSupervisedCourse`, `createSupervisedCourse`, `CourseWorkflowError` | `course-supervision-db.spec` |
| `/api/organization/api-keys/[keyId]` | DELETE | `getServerAccessContext`, `revokeOrganizationApiKey`, `getOrganizationScopes` | `organization-panel-analytics-db.spec` |
| `/api/organization/api-keys` | GET, POST | `getServerAccessContext`, `getOrganizationScopes`, `createOrganizationApiKey`, `listOrganizationApiKeys` | `organization-panel-analytics-db.spec` |
| `/api/organization/overview` | GET | `getServerAccessContext`, `getOrganizationScopes` | `role-applications-db.spec` |
| `/api/organization/students/[studentId]` | DELETE | `getServerAccessContext`, `deleteOrganizationStudent` | — |
| `/api/organization/students/import` | POST | `getServerAccessContext`, `getOrganizationScopes`, `createOrganizationStudent`, `OrganizationStudentError`, `parseStudentImport`, `studentInputSchema`, `readFormDataAtMost`, `RequestBodyLimitError` | `organization-panel-analytics-db.spec` |
| `/api/organization/students` | GET, POST | `getServerAccessContext`, `getOrganizationScopes`, `OrganizationStudentError`, `createOrganizationStudent`, `listOrganizationStudents`, `organizationGradePilotEnabled`, `studentInputSchema` | `organization-panel-analytics-db.spec` |
| `/api/benefactor/overview` | GET | `getServerAccessContext`, `getBenefactorScopes` | `role-applications-db.spec` |
| `/api/student/ai-tutor/practice` | GET, POST | `getDb`, `assessmentExamAttempts`, `getServerAccessContext`, `validSameOrigin`, `getSeedPractice`, `gradeSeedPractice`, `isSeedTopicId`, `hasStudentEntitlement`, `getLatestStudentTutorTopic`, `getStudentTutorPracticeStats`, `recordStudentTutorPracticeOutcome` | `student-learning-assessment-db.spec`, `dena-ai-content-permissions-db.spec` |
| `/api/student/ai-tutor/profile` | GET, POST, DELETE | `getServerAccessContext`, `validSameOrigin`, `clearStudentTutorTopics`, `listStudentTutorTopics`, `listStudentTutorVideoGuidanceConceptIds`, `listStudentTutorVideoHelpfulConceptIds`, `recordStudentTutorLessonFeedback`, `learningConceptIdSchema` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `dena-ai-content-permissions-db.spec` |
| `/api/student/ai-tutor` | POST | `getServerAccessContext`, `validSameOrigin`, `getDb`, `assessmentExamAttempts`, `hasStudentEntitlement`, `answerFromSeedCorpus`, `applySeedPracticeGuidance`, `getSeedPractice`, `isSeedTopicId`, `SEED_CORPUS_VERSION`, `getStudentTutorPracticeStats`, `recordStudentTutorTopic`, `isStudentVideoTutorSourceAvailable`, `retrieveStudentVideoTranscript`, `explainWithLocalQwen`, `getStudentPractice` | `student-learning-assessment-db.spec`, `dena-ai-content-permissions-db.spec` |
| `/api/student/ai-tutor/sources` | GET | `getDb`, `getServerAccessContext`, `privateMediaAssets`, `hasStudentEntitlement` | `dena-ai-content-permissions-db.spec` |
| `/api/student/ai-tutor/video-feedback` | POST | `getDb`, `assessmentExamAttempts`, `getServerAccessContext`, `validSameOrigin`, `isStudentVideoTutorSourceAvailable`, `recordStudentTutorVideoFeedback` | `dena-ai-content-permissions-db.spec` |
| `/api/student/courses/[courseId]/assessments/[assessmentId]/attempts/[attemptId]/lesson-reviews` | POST | `getServerAccessContext`, `validSameOrigin`, `acknowledgeStudentLearningAssessmentLessonReview`, `learningAssessmentLessonReview`, `hasStudentEntitlement` | — |
| `/api/student/courses/[courseId]/assessments/[assessmentId]/attempts/[attemptId]` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `LearningAssessmentUnavailable`, `getStudentLearningAssessmentAttempt`, `learningAssessmentAnswers`, `submitStudentLearningAssessment`, `hasStudentEntitlement` | `student-learning-assessment-db.spec` |
| `/api/student/courses/[courseId]/assessments/[assessmentId]/attempts` | POST | `getServerAccessContext`, `validSameOrigin`, `LearningAssessmentUnavailable`, `startStudentLearningAssessment`, `hasStudentEntitlement` | `student-learning-assessment-db.spec` |
| `/api/student/courses/[courseId]/assessments` | GET | `getServerAccessContext`, `hasStudentEntitlement`, `getStudentLearningAssessments` | `student-learning-assessment-db.spec` |
| `/api/student/courses/[courseId]/assets` | GET | `getServerAccessContext`, `hasStudentEntitlement`, `getStudentVideoProgress` | `student-private-media-db.spec` |
| `/api/student/courses/[courseId]/cancel` | POST | `getDb`, `studentEnrollments`, `getServerAccessContext`, `validSameOrigin` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `course-team-communications-db.spec` |
| `/api/student/courses/[courseId]/conversations` | GET | `getServerAccessContext`, `getStudentCourseConversationList` | `course-team-communications-db.spec` |
| `/api/student/courses/[courseId]/enroll` | POST | `getServerAccessContext`, `validSameOrigin`, `enrollFreeCourse`, `StudentEnrollmentError` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `media-ingest-db.spec` |
| `/api/student/courses/[courseId]/media/[assetId]/completion` | POST, DELETE | `getServerAccessContext`, `validSameOrigin`, `hasStudentEntitlement`, `isReadyVideoOfCourse`, `setStudentVideoCompletion` | — |
| `/api/student/courses/[courseId]/media/[assetId]/note` | PUT, DELETE | `getServerAccessContext`, `validSameOrigin`, `hasStudentEntitlement`, `isReadyVideoOfCourse`, `setStudentVideoNote` | — |
| `/api/student/courses/[courseId]/media/[assetId]` | GET, HEAD | `getServerAccessContext`, `configuredPrivateMediaOrigin`, `getApprovedPrivateAsset`, `safeMediaRange`, `validatedPrivateMediaResponse` | `student-private-media-db.spec`, `media-ingest-db.spec` |
| `/api/student/courses/[courseId]/practice` | GET, POST | `isSeedTopicId`, `ensureStudentTutorTopic`, `recordStudentTutorPracticeOutcome`, `getServerAccessContext`, `validSameOrigin`, `hasStudentEntitlement`, `getStudentPractice`, `practiceAnswer`, `submitStudentPractice` | `student-learning-assessment-db.spec`, `student-private-media-db.spec` |
| `/api/student/courses/[courseId]` | GET | `getServerAccessContext`, `getStudentCourseDetail` | `student-private-media-db.spec` |
| `/api/student/courses/[courseId]/team/[teamMemberId]/conversation` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `getStudentCourseConversation`, `sendStudentCourseMessage`, `studentCourseMessageInput` | `course-team-communications-db.spec` |
| `/api/student/courses/[courseId]/team/[teamMemberId]/problem-solving` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `createStudentProblemSolvingRequest`, `getStudentProblemSolving`, `problemSolvingRequestInput` | `course-team-communications-db.spec` |
| `/api/student/courses/[courseId]/team` | GET | `getServerAccessContext`, `getStudentCourseTeam` | `course-team-communications-db.spec` |
| `/api/student/courses` | GET | `getServerAccessContext`, `InvalidCourseCatalogQuery`, `listStudentCatalog`, `readCatalogQuery` | `student-learning-assessment-db.spec`, `student-private-media-db.spec`, `media-ingest-db.spec` |
| `/api/student/demo/actions` | POST | `isStudentDemoEnabled`, `applyDemoAction`, `decodeDemoState`, `DEMO_COOKIE`, `DemoInputError`, `encodeDemoState` | `student-demo.spec` |
| `/api/student/demo/practice` | POST | `gradeDemoPractice`, `isStudentDemoEnabled` | — |
| `/api/student/demo` | GET | `demoStudentWorkspace`, `isStudentDemoEnabled`, `decodeDemoState`, `DEMO_COOKIE`, `demoEvaluationQuestions` | `student-demo.spec` |
| `/api/student/elite-intake` | POST | `getServerAccessContext`, `validSameOrigin`, `eliteIntakeEnabled`, `EliteIntakeError`, `submitEliteIntake` | `role-applications-db.spec` |
| `/api/student/exams/[examId]/attempts/[attemptId]/answers` | PATCH | `getServerAccessContext`, `validSameOrigin`, `ExamManagementError`, `saveStudentExamAnswers`, `studentExamAnswersInput` | `student-learning-assessment-db.spec` |
| `/api/student/exams/[examId]/attempts/[attemptId]` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `ExamManagementError`, `getStudentExamAttempt`, `submitStudentExamAttempt` | `student-learning-assessment-db.spec` |
| `/api/student/exams/[examId]/attempts` | POST | `getServerAccessContext`, `validSameOrigin`, `ExamManagementError`, `startStudentExam` | `student-learning-assessment-db.spec` |
| `/api/student/exams` | GET | `getServerAccessContext`, `getStudentExamCatalog` | — |
| `/api/student/private-notes` | GET, DELETE | `getServerAccessContext`, `validSameOrigin`, `countStudentVideoNotes`, `deleteAllStudentVideoNotes` | `student-private-media-db.spec` |
| `/api/student/profile/phone-change/request` | POST | `getServerIdentity`, `validSameOrigin`, `requestStudentPhoneChange`, `StudentPhoneChangeError` | `phone-otp-db.spec` |
| `/api/student/profile/phone-change/verify` | POST | `getServerIdentity`, `validSameOrigin`, `StudentPhoneChangeError`, `verifyStudentPhoneChange` | `phone-otp-db.spec` |
| `/api/student/progress` | GET | `getServerAccessContext`, `getStudentProgressOverview` | `student-private-media-db.spec` |
| `/api/student/service-calls/[callId]/end` | POST | `getServerAccessContext`, `validSameOrigin`, `StudentServiceCallError`, `endStudentServiceCall` | `institute-service-orders-db.spec` |
| `/api/student/services/[serviceId]/orders` | POST | `getServerAccessContext`, `validSameOrigin`, `createServiceOrderInput`, `createStudentServiceOrder`, `StudentServiceOrderError` | `institute-service-orders-db.spec` |
| `/api/student/services/orders/[orderId]/cancel` | POST | `getServerAccessContext`, `validSameOrigin`, `cancelStudentServiceOrder`, `StudentServiceOrderError` | `institute-service-orders-db.spec` |
| `/api/student/services/orders` | GET | `getServerAccessContext`, `getStudentServiceOrders` | — |
| `/api/student/services` | GET | `getServerAccessContext`, `getStudentServiceCatalog` | — |
| `/api/course-team/assignments/[teamMemberId]/conversations/[conversationId]` | GET, POST | `getServerIdentity`, `validSameOrigin`, `courseTeamReplyInput`, `getCourseTeamConversation`, `sendCourseTeamReply` | `course-team-communications-db.spec` |
| `/api/course-team/assignments/[teamMemberId]/problem-solving/requests/[requestId]` | PATCH | `getServerIdentity`, `validSameOrigin`, `decideSupporterProblemRequest`, `supporterProblemRequestDecision` | `course-team-communications-db.spec` |
| `/api/course-team/assignments/[teamMemberId]/problem-solving/sessions/[sessionId]` | PATCH | `getServerIdentity`, `validSameOrigin`, `decideSupporterSession`, `supporterSessionDecision` | `course-team-communications-db.spec` |
| `/api/support/notifications/[notificationId]` | PATCH | `getServerAccessContext`, `validSameOrigin`, `markTechnicalSupportNotificationRead` | `technical-support-db.spec` |
| `/api/support/notifications` | GET | `getServerAccessContext`, `listTechnicalSupportNotifications` | `technical-support-db.spec` |
| `/api/support/tickets/[ticketId]/attachments/[attachmentId]` | GET | `getServerAccessContext`, `downloadReadySupportAttachment` | — |
| `/api/support/tickets/[ticketId]/attachments` | POST | `getServerAccessContext`, `validSameOrigin`, `readFormDataAtMost`, `RequestBodyLimitError`, `MAX_SUPPORT_ATTACHMENT_BYTES`, `MAX_SUPPORT_ATTACHMENTS_PER_TICKET`, `listSupportTicketAttachments`, `uploadSupportAttachment` | — |
| `/api/support/tickets/[ticketId]` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `readRequestTextAtMost`, `RequestBodyLimitError`, `newTechnicalSupportMessage`, `readTechnicalSupportTicket`, `replyToTechnicalSupportTicket` | `technical-support-db.spec` |
| `/api/support/tickets` | GET, POST | `getServerAccessContext`, `validSameOrigin`, `readRequestTextAtMost`, `RequestBodyLimitError`, `createTechnicalSupportTicket`, `listRequesterTechnicalSupportTickets`, `newTechnicalSupportTicket` | `technical-support-db.spec`, `technical-support-access.spec` |

## دروازه‌های تحویل

هر مورد را جداگانه روی سرور آزمایشی و با دادهٔ مصنوعی یا مجاز تأیید کنید: نشست و نقش‌های مستقل؛ دسترسی متقاطع و لغو مجوز؛ نوشتن/ویرایش و بازگشت صفحه؛ رسید/پرداخت در sandbox ارائه‌دهنده؛ رسانه و تماس آزمایشی؛ کار عملیاتی از گوشی واقعی. مقایسه صفحه‌ها و پیش‌نویس به‌تنهایی مجوز ادغام یا انتشار نیست.
