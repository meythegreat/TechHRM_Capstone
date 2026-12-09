import { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
    BookOpen,
    ChevronDown,
    Search,
    CircleHelp,
    Lightbulb,
    ListOrdered,
    Sparkles,
    X,
    Info,
} from 'lucide-react';

type HelpAudience = 'Student' | 'Supervisor' | 'Department Secretary' | 'Immediate Supervisor' | 'WSPO Staff' | 'Super Admin' | 'all';

interface HelpTopic {
    id: string;
    title: string;
    summary: string;
    about: string;
    audience: HelpAudience[];
    steps: string[];
    tips?: string[];
}

const HELP_TOPICS: HelpTopic[] = [
    {
        id: 'student-dashboard',
        title: 'Dashboard',
        summary: 'Your home page after you sign in.',
        about:
            'The Dashboard shows a quick summary of your work-study progress. You can see your office, hours progress, performance, open disciplinary items, supervisors, upcoming shifts, and a calendar of work and class days.',
        audience: ['Student'],
        steps: [
            'Click Dashboard in the left menu.',
            'Check your hours progress and how close you are to the required hours.',
            'Review this week and this month against the 20/25 weekly and 100 monthly limits. Ask your supervisor for an Extra Hours letter if you need up to 25 hours/week.',
            'Look at your assigned office and supervisor names.',
            "Use the calendar to move between months and select a day to see your work or class lists. Days with classes or work are highlighted, and today's schedule stays at the top. Happening now cycles through the blocks in progress, and Expand opens the full list. Click the calendar header to collapse or expand it. Connect Google sends your duty, class, holidays, and class breaks to a personal Gmail calendar when they are saved.",
            'Check Upcoming Shifts so you know when to report for duty.',
            'Use the left menu when you need Attendance, Schedule, Requirements, or other pages.',
        ],
        tips: [
            'This page is for viewing only. You cannot edit records here.',
            'The page refreshes on its own, so new updates can appear without reloading.',
        ],
    },
    {
        id: 'student-attendance',
        title: 'Attendance / DTR',
        summary: 'Clock in and clock out for your duty.',
        about:
            'Attendance / DTR is where you record your daily time. You can clock in and out using a supervisor passcode or a live QR code. If you have more than one shift in the morning or afternoon, clock out of the current shift before the next one. Each shift is recorded on the DTR. If a class is meeting and the teacher does not hold it, use Class-hours clock-in: choose that class, enter the reason, and submit. Your supervisor approves it before you are clocked in. Clock out afterward so the hours are added the same way as a normal clock-in. When the office had no internet, use Offline manual attendance to request time in and time out. You can submit while offline — the request stays on your device and uploads when you are back online; hours appear on your DTR only after your supervisor approves. You can also preview your DTR and check recent logs with statuses like Accepted, Rejected, Pending, or Timed in.',
        audience: ['Student'],
        steps: [
            'Click Attendance / DTR in the left menu.',
            'Choose Passcode or QR at the top of the page.',
            'Ask your supervisor for the current passcode, or scan the QR code they show.',
            'Click Clock In when your duty starts.',
            'Click Clock Out any time after you clock in. The recorded time is that moment, and the entry is approved right away.',
            'If your teacher does not meet during a class, open Class-hours clock-in, choose that class, check the subject, schedule, room, and instructor, enter the reason, and submit. You can submit only while that class is meeting. After your supervisor approves, you are clocked in. Clock out with the passcode or QR when the duty ends.',
            'If the office had no internet, open Offline manual attendance, enter time in and time out (add more shifts if needed), then submit. If you are still offline, the request is saved on this device and uploads automatically when you reconnect (or tap Upload now).',
            'Wait for supervisor approval. Approved shifts are credited on your DTR.',
            'Open DTR Preview to review your recorded times.',
            'Check Recent Logs. An open shift shows Timed in. After you clock out, it shows Accepted.',
        ],
        tips: [
            'You can usually clock in starting 30 minutes before your shift begins.',
            'If you are already timed in, clock out first before starting another duty.',
            'Cleaning, devotionals, and assemblies use their own passcode or QR. Clock in, then time out the same way. Hours are added only when you time out, and only if the clock-in was on time.',
            'Janitorial duty usually needs no code. On Attendance / DTR, choose Photo under Janitorial duty. You can record it twice a day: morning 5:00–7:00 AM and afternoon 5:00–9:00 PM, one entry in each window. The first surroundings photo starts your clock-in, and the last photo ends your clock-out. The rear camera light turns on while you frame the photo. Tap Light on if it stays dark. The phone’s own flashlight stays locked while this page is using the camera, so use Camera with flash if Light on does not light the scene. If your janitorial supervisor is with you, you can choose Supervisor code instead. That supervisor can approve, deduct hours, and add a note. The immediate supervisor has the final say. An accepted entry records up to 4 hours from clock-in.',
            'If you have no work schedule yet, follow the attendance rules set by WSPO.',
            'You may work up to 20 hours per week by default. Past 20 hours needs administrator approval (up to 25). The monthly maximum is 100 hours.',
            'Offline requests do not replace normal passcode or QR clock-in when the office is online.',
        ],
    },
    {
        id: 'student-janitorial-code',
        title: 'Janitorial code',
        summary: 'Show the live code for your janitorial roster.',
        about:
            'Janitorial code is for the student assigned as a janitorial supervisor. Members normally clock in and out with surroundings photos and no code. Show the passcode or QR only when you are with the group and they choose Supervisor code. Each code lasts 30 seconds. You can approve, deduct duty hours, and add a note. The immediate supervisor has the final say before hours are recorded. You also take one on-the-spot photo at the area so your own 4 supervising hours can be credited. One supervisor covers at most 3 areas, with one credit per day.',
        audience: ['Student'],
        steps: [
            'Open Janitorial code in the left menu. It appears only if you are the leader of a janitorial group.',
            'If you cover more than one area, choose the group first.',
            'Show the passcode or the QR only when a member chooses Supervisor code because you are with them.',
            'Wait for the code to refresh, then show the new one. An old photo or a copied code stops working after 30 seconds.',
            'Under Photo review, surroundings photos appear even while the student is still clocked in. After they clock out, approve or decline, deduct hours if needed, and add a note. That decision waits for the immediate supervisor.',
            'Under Supervising hours, open the camera and take one photo at the area. Gallery photos are not accepted. The rear camera light turns on when the phone allows it.',
            'Under Offline requests, record the same kind of decision for manual janitorial entries submitted when a code could not be scanned.',
        ],
        tips: [
            'Department daily codes and campus activity codes do not clock janitorial duty.',
            'The WSPO Coordinator assigns leaders and their groups. Request extra members from Janitorial members. You cannot create a group from this page.',
            'To be absent, submit an absence request with the date and reason. Members can use a code again until the WSPO coordinator approves it.',
        ],
    },
    {
        id: 'janitorial-final-say',
        title: 'Janitorial final say',
        summary: 'Confirm janitorial hours after the janitorial supervisor’s decision.',
        about:
            'The immediate supervisor is a separate account from the department secretary. The janitorial supervisor can approve, deduct duty hours, and add a note. The immediate supervisor reviews that recommendation and has the final say for their department. If they report one or more future dates with a reason, the department supervisor can approve on those dates. Leave itself stays on the department’s manual application.',
        audience: ['Immediate Supervisor', 'Supervisor'],
        steps: [
            'Immediate supervisors open Janitorial final say on the dashboard.',
            'Read the janitorial supervisor’s approval or decline, any deducted hours, and the note.',
            'Accept to record the remaining hours on the DTR, or decline to record none.',
            'To be away, report a single future date or several, and include a reason. The department supervisor can then decide for those dates.',
            'A janitorial supervisor’s own 4 supervising hours also wait here, after they submit an on-the-spot photo.',
        ],
        tips: [
            'One janitorial supervisor covers at most 3 areas and is credited once per day.',
            'Each group has up to 6 members.',
            'The department secretary and the department supervisor cannot be assigned as the immediate supervisor.',
        ],
    },
    {
        id: 'student-hours',
        title: 'Hours Rendered',
        summary: 'See how many hours you have worked in a date range.',
        about:
            'Hours Rendered shows your duty summary for the dates you choose. It includes your DTR hours, duty deductions, special or activity hours, and an estimated peso amount. It also reflects weekly and monthly hour limits: 20 hours/week by default, up to 25 with administrator approval, and 100 hours/month maximum.',
        audience: ['Student'],
        steps: [
            'Click Hours Rendered in the left menu.',
            'Pick a month, or set From and To dates for a custom range.',
            'Read the grand total and the estimated amount shown.',
            'Review the breakdown cells such as DTR hours, deductions, cleaning, and meetings.',
            'Scroll the activity hours list to see each activity and its status.',
            'Check the week and month limit counters so you know how many hours you can still add.',
        ],
        tips: [
            'This page is view-only. You cannot change the numbers yourself.',
            'A common formula is: DTR hours minus deductions, plus approved activity hours.',
            'Tell your supervisor if a day or total looks wrong.',
            'If you need more than 20 hours in a week, request an extension from your Dashboard before you hit the limit.',
        ],
    },
    {
        id: 'student-hour-limits',
        title: 'Weekly and monthly hour limits',
        summary: 'How many hours you may work each week and month.',
        about:
            'Working students may work up to 20 hours per week without special approval. With an approved Extra Hours letter, you may work up to 25 hours per week for the covered period. The usual monthly maximum is 100 hours. The system blocks new clock-ins and caps credited hours when these limits are reached, unless User Management has allowed that student to exceed them.',
        audience: ['Student'],
        steps: [
            'Open Dashboard to see your current week and month hour usage.',
            'Work normally while you stay at or under 20 hours for the week.',
            'If you need up to 25 hours/week, ask your supervisor to prepare an Extra Hours letter.',
            'After WSPO records the signed letter, you may work up to 25 hours each week during the approved period, or until you reach 100 hours for the month.',
        ],
        tips: [
            'Extra Hours is a wet-signed permission letter (different from Extra Service, which is for specific dates or events).',
            'Monthly 100 hours is the usual maximum. User Management can allow a specific student to record hours past 25 per week and 100 per month.',
            'Clock-out may credit fewer hours than your shift length if you are about to exceed a limit.',
        ],
    },
    {
        id: 'student-schedule',
        title: 'My Schedule',
        summary: 'Submit class and duty schedules, and request a change to an approved shift.',
        about:
            'My Schedule lists your approved work shifts and class blocks. You can submit a class schedule for your office supervisor and a duty schedule for the WSPO coordinator. A class submission needs a photo or PDF of your registration form. A duty submission needs a photo or PDF of your duty schedule. Nothing becomes active until it is approved. A work shift that is already approved can still be sent back as an edit request.',
        audience: ['Student'],
        steps: [
            'Click My Schedule in the left menu.',
            'Choose Class or Duty, add the days and times, and attach the required photo or PDF.',
            'Submit the class schedule for your office supervisor, or the duty schedule for the WSPO coordinator.',
            'Wait on that page. You can withdraw a submission that is still waiting.',
            'After approval, the blocks appear under Work Schedule or Class Schedule.',
            'If an approved work shift needs a change, click Request Edit, choose the shift, and write a short reason.',
        ],
        tips: [
            'You can have one class submission and one duty submission waiting at a time.',
            'Approval updates the days in that submission. Other approved days stay on your schedule.',
            'Keep following your current schedule until the new one is approved.',
            'Request Edit is only for a work shift that is already on your schedule. It does not change the time by itself.',
        ],
    },
    {
        id: 'student-requirements',
        title: 'Requirements',
        summary: 'Upload the documents needed for the program.',
        about:
            'Requirements is where you submit documents for verification. Common types include Medical Clearance, Parents Consent, Copy of Grades, Certificate of Enrollment, and Good Moral Character. Each upload shows a status so you know what is still pending.',
        audience: ['Student'],
        steps: [
            'Click Requirements in the left menu.',
            'Choose the document type from the list.',
            'Select a clear PDF, JPG, or PNG file from your device.',
            'Click Upload Document.',
            'Check the list below to see if the file is pending, verified, or rejected.',
            'Open the file from the list if you want to double-check what you uploaded.',
            'If a file is rejected, read the remarks, fix the problem, and upload again.',
        ],
        tips: [
            'Use a clear, readable scan or photo.',
            'The page shows whether you are Fully Compliant or still Pending.',
            'Keep uploading until every required document is verified.',
        ],
    },
    {
        id: 'student-disciplinary',
        title: 'Disciplinary Records',
        summary: 'View notes about your duty conduct and file an appeal when allowed.',
        about:
            'Disciplinary Records (also called Disciplinary Board) shows infractions or penalties linked to your account. When a record allows it, you can file an appeal with a short explanation.',
        audience: ['Student'],
        steps: [
            'Click Disciplinary Records in the left menu.',
            'Read each record, including the date, remarks, and status.',
            'If File Appeal is available, open it and write a clear note.',
            'Submit the appeal, or cancel if you change your mind.',
            'Ask your supervisor or WSPO staff if you need more explanation.',
        ],
        tips: [
            'You can appeal only when the record allows it (for example, when it is Active or Resolved and has no previous appeal notes).',
            'Pending penalties may not be ready for appeal yet.',
        ],
    },
    {
        id: 'student-application',
        title: 'Application Status',
        summary: 'Track your work-study application from start to assignment.',
        about:
            'Application Status shows where your application is in the process. Stages usually move from Received to Interview, Training, For Result, Approved, and Assigned. If your application is rejected, the page can show the reason.',
        audience: ['Student'],
        steps: [
            'Click Application Status in the left menu.',
            'Follow the stage timeline to see your current step.',
            'Check for an interview schedule if one has been set.',
            'If the application was rejected, read the reason carefully.',
            'Complete any missing requirements in the Requirements page if staff asked for documents.',
        ],
        tips: [
            'This page is for viewing progress. You cannot move the stage yourself.',
            'If something looks stuck, contact WSPO staff for an update.',
        ],
    },
    {
        id: 'student-messages',
        title: 'Messages',
        summary: 'Chat with any signed-in WoSPIS user.',
        about:
            'Messages lets you send direct or group chats to supervisors, WSPO staff, or other students. Outbound messages show Sent, then Delivered when the other person receives them in their inbox, then Seen when they open the chat. On phones, use search and New Message from the inbox list; open a chat for a full-screen thread and Back to return.',
        audience: ['Student'],
        steps: [
            'Click Messages in the left menu, or open the chat button at the bottom-right. Hover or tap it to pick a person and message them without leaving the page.',
            'Search people, open a conversation in the floating chat, and press Enter or Send. Use the expand button when you want the full Messages page.',
            'Open their conversation, type your message, then press Enter or click Send.',
            'Archive a chat to hide it, then restore it later from the Archived tab. Delete removes it for you only.',
            'If you get a New Message notification, open it to jump back to Messages.',
        ],
        tips: [
            'You can only message other signed-in accounts, not applicants who have not been enrolled yet.',
            'Online status follows your signed-in session across the whole system, not only the Messages page.',
        ],
    },
    {
        id: 'student-settings',
        title: 'Settings',
        summary: 'Update your photo or password.',
        about:
            'Settings lets you manage your profile photo and password. Your name, student ID, course, office, and supervisor are shown for reference and usually cannot be edited here.',
        audience: ['Student'],
        steps: [
            'Click Settings in the left menu.',
            'To change your photo, upload an image, crop it, then save. You can also remove the current photo.',
            'Review your locked profile details to confirm they are correct.',
            'To change your password, enter your current password, then enter the new password twice.',
            'Use show/hide if you want to check what you typed.',
            'Save your changes and wait for the success message.',
        ],
        tips: [
            'Profile photos should be JPG or PNG and not larger than 2MB.',
            'New passwords must be at least 6 characters.',
            'If your name, course, or office is wrong, ask WSPO staff to update it.',
        ],
    },
    {
        id: 'staff-dashboard',
        title: 'Dashboard',
        summary: 'A quick overview of students, offices, and items that need attention.',
        about:
            'The staff Dashboard is your starting point. Supervisors and WSPO staff see a workspace overview with active students, pending items, hours, calendars, and student cards. Super Admins see a wider campus command view with enrolled and active student summaries.',
        audience: ['Supervisor', 'WSPO Staff', 'Super Admin'],
        steps: [
            'Click Dashboard in the left menu.',
            'Review the summary cards for active students, pending approvals, and hours.',
            'Open cards or modals (like Active Now) when you need more detail.',
            'Use the organization calendar to check work and class days. Happening now cycles through shifts in progress, and Expand opens the full list. Connect Google sends the duty and class schedules on this calendar, plus holidays and class breaks, to your Gmail account when they are saved.',
            'Open a student card when you need a closer look at that student.',
            'Use the left menu to jump into Timesheets, Schedules, Attendance Hub, or other tools.',
        ],
        tips: [
            'WSPO staff may see a shortcut to Applications for new sign-ups.',
            'Most dashboard items are for monitoring. Actual approvals happen in other pages.',
        ],
    },
    {
        id: 'staff-timesheets',
        title: 'Timesheets',
        summary: 'Review and manage student daily time records.',
        about:
            'Timesheets shows student attendance logs. A student clock-out is approved immediately, and a supervisor manual time entry is accepted when it is saved. Students may also submit offline manual attendance requests when an office had no internet; those stay pending until you approve or reject them. Approving credits closed shifts on the student DTR. Supervisors and WSPO staff can accept or reject pending rows, print monthly DTRs, and process Extra Hours letters that raise the weekly cap from 20 to 25. Super Admins can browse and filter records, force clock-out forgotten open regular-duty and group-activity sessions (selected or bulk), and add, edit, or remove holidays and class breaks.',
        audience: ['Supervisor', 'WSPO Staff', 'Super Admin'],
        steps: [
            'Click Timesheets in the left menu.',
            'Use the date controls (previous, next, Today, or jump) to find the day you need.',
            'Filter or search by student, department, or office when available.',
            'Student clock-outs and supervisor manual entries are already approved. For a row that is still pending, click Accept if the time is correct, or Reject if it is not.',
            'Review Offline attendance requests. Approve to credit the listed shifts on the student DTR, or Reject if the times are wrong.',
            'Review Extra Hours near the top. Supervisors Save & Print the letter, collect wet signatures, then upload the signed scan. WSPO records Approve 25 or Decline.',
            'Open a student monthly DTR when you need to review or print the full sheet.',
            'Use Manual Timesheet Override to add one or more shifts, or to edit time in and time out, including a date that has no DTR yet. The shifts are accepted as soon as you save them. Each shift is its own row.',
            'To remove duty time, select one or more DTR rows and delete them. A remark is required, for example when those hours were used for class.',
            'WSPO staff manage holidays and class breaks from the Holidays & Class Breaks section on Timesheets. Super Admins use the same section on their Timesheets page.',
            'Super Admins: use Force clock-out at the top of Timesheets to select specific open sessions or bulk-close every open regular and activity row.',
        ],
        tips: [
            'Supervisors usually handle students in their own department.',
            'WSPO staff can add, edit, or remove DTR times for any working student, even when that day has no recorded time yet. Deleting a row always asks for a remark.',
            'Super Admin history filters stay audit-oriented. Force clock-out and holidays or class breaks are the documented write actions on this page.',
            'Students are limited to 20 hours/week unless you approve an extension, and to 100 hours/month. User Management can allow a student to record hours past both.',
            'Offline requests are for no-internet offices. Prefer passcode or QR when connectivity is available.',
        ],
    },
    {
        id: 'staff-schedules',
        title: 'Schedules',
        summary: 'Manage work shifts, class schedules, and schedule requests.',
        about:
            'Schedules (Schedule Master) is where work and class blocks are managed. WSPO coordinators or secretaries can set the semester, assign shifts, and process requests. Supervisors can view their department schedules and send staffing requests, including Extra Service requests that require a system-generated approval letter with wet signatures. Super Admins can review schedules with filters.',
        audience: ['Supervisor', 'WSPO Staff', 'Super Admin'],
        steps: [
            'Click Schedules in the left menu.',
            'Make sure a semester is set before adding or assigning schedules.',
            'Use filters (name, day, department, date/time) to find the right records.',
            'Add a class or assign a work shift when your role allows it. You can stack several classes and work shifts for the same student, then save them together. A class only needs a start and end time. The class name is optional.',
            'Edit or remove a schedule if the day or time needs correction.',
            'Review student edit requests and approve or reject them with a note.',
            'Review schedule submissions. Office supervisors approve class schedules after checking the registration form. The WSPO coordinator approves duty schedules after checking the duty-schedule photo. Mark Leave out on any block the student entered by mistake, add a note, then approve the rest. Approving updates only the days in that submission. Other approved days stay.',
            'Supervisors can submit a staffing request when more student workers are needed.',
            'For Extra Service / Special Request duty, use Save & Print Approval Letter (this stores a draft), collect wet signatures, then upload the signed scan and transmit to send it to WSPO.',
        ],
        tips: [
            'Assign and Add controls stay disabled until a semester is set.',
            'Not every WSPO office title can edit schedules—usually coordinator or secretary roles.',
            'Super Admin access on this page is mostly for reviewing, not editing.',
            'Extra Service letters need signatures from the supervisor, WSPO Coordinator, Guidance Committee Chair, VP-Administration, VP-Finance, and the University President.',
        ],
    },
    {
        id: 'staff-evaluation',
        title: 'Evaluation',
        summary: 'Fill and approve the monthly WSA Evaluation Form.',
        about:
            'Evaluation is its own section. Department supervisors and department secretaries fill one form for one student assistant in their office. The office, semester, school year, and date are filled in automatically. The form prints on long coupon paper (8.5 × 13 inches). After a signature proof is attached, it goes to the WSPO coordinator for approval.',
        audience: ['Supervisor', 'Department Secretary', 'WSPO Staff', 'Super Admin'],
        steps: [
            'Open Evaluation in the left menu.',
            'Confirm the office, semester, school year, and date. If you cover more than one office, choose one office first.',
            'Search the student assistants in that office and select one name.',
            'Choose one rating for each performance standard.',
            'Type the supervisor’s comments.',
            'Check one recommendation: Retained, Replace, or Suspension.',
            'Type the Evaluated by and Attested by names.',
            'Print the form on long coupon paper (8.5 × 13). In the print dialog, choose that paper size, set margins to None, and keep the scale at 100%.',
            'Collect the wet signature of the immediate supervisor, the department head, or both.',
            'Upload a photo or scan of the signed form, then submit it to the WSPO coordinator.',
            'WSPO coordinator: open For approval, review the signature proof, then approve or return the form.',
        ],
        tips: [
            'The document preview on the page shows the long coupon as you fill it in.',
            'Each form is for one student assistant in one office. Start another form for the next student.',
            'A student can have one evaluation per office each month.',
            'One signed copy of the whole form is required. Use Clear if you want to empty the form, and confirm before it is wiped.',
            'Super Admin can view submitted evaluations. Approval stays with the WSPO coordinator.',
        ],
    },
    {
        id: 'staff-attendance-hub',
        title: 'Attendance Hub',
        summary: 'Show passcodes or QR codes so students can clock in.',
        about:
            'Attendance Hub is the live attendance tool. Supervisors and WSPO staff can show a rotating passcode or QR code for students. They can also watch for unusual activity and decide class-hours clock-in requests from students in their assigned departments. Approving one clocks the student in. Hours are added when that student clocks out. Super Admins see an audit-style login table instead of generating codes.',
        audience: ['Supervisor', 'WSPO Staff', 'Super Admin'],
        steps: [
            'Click Attendance Hub in the left menu.',
            'Switch between Passcode and QR depending on how students will clock in.',
            'Show the current code or QR to students who are ready to time in.',
            'Copy the passcode if you need to share it quickly, or expand the QR for easier scanning.',
            'Check the anomaly count if the page flags unusual attendance activity.',
            'Review Class-hours clock-in requests. These are students in your departments who asked to duty because a class did not meet. Approve to clock them in, or Reject to leave the DTR unchanged.',
            'WSPO Coordinator or Secretary: open Attendance Hub → Activity QR → Groups (campus cleaning / activity rosters). President can check attendance but cannot edit those rosters. Janitorial leaders and groups are for the WSPO Coordinator only.',
            "In Groups, choose one leader first, then add members. That leader opens today's activity QR. In Janitorial leaders, add a student from any department, then add up to 3 groups in different cleaning areas under that leader. Select up to 3 department areas for each group. The immediate supervisor for each department is assigned automatically. If a department has no immediate supervisor account, the WSPO coordinator gives the final say. Members can still come from other departments, up to 6. The department supervisor can approve only after the immediate supervisor reports an absence in advance.",
            'Super Admins can browse the login and logout table and move through pages of records.',
        ],
        tips: [
            'Passcodes and QR codes are usually limited to your department or office scope.',
            'Super Admins cannot generate student clock-in codes from this page.',
            'Ask students to clock out before starting a new duty session.',
            'If Groups is missing, confirm the account is WSPO Coordinator or WSPO Secretary, then sign out and back in. Janitorial leaders appears for the WSPO Coordinator.',
        ],
    },
    {
        id: 'staff-compliance',
        title: 'Compliance',
        summary: 'Report, review, and resolve student infractions.',
        about:
            'Compliance (Infraction Manager) tracks disciplinary cases. Supervisors can report infractions for students in their departments. The WSPO coordinator can see and select every registered working student. WSPO staff can issue penalties, decide pending cases, and handle appeals. Super Admins can view and filter records but usually cannot file or resolve cases here.',
        audience: ['Supervisor', 'WSPO Staff', 'Super Admin'],
        steps: [
            'Click Compliance in the left menu.',
            'Use the Offenses, Performance, or Year-end Awards tabs when they appear.',
            'Supervisors: click Report Infraction, choose the student, and write a clear note.',
            'WSPO staff: issue an infraction with the correct penalty, or decide a pending report.',
            'Resolve a case, keep a penalty, dismiss it, or decide an appeal when those actions are available.',
            'Super Admins: search or filter by name, department, or offense to review history.',
        ],
        tips: [
            'Offenses are Late (minor, supervisor-dependent), Absent (major), and AWOL (major).',
            '3 consecutive Assembly & General Cleaning absences automatically suspend for 1 semester.',
            '3 department replacements automatically suspend the student.',
            'Keep notes factual and easy to understand.',
            'Supervisor reports may wait for WSPO coordinator decision when the penalty is still Pending.',
            'Super Admin use of this page is mostly for monitoring.',
        ],
    },
    {
        id: 'staff-document-review',
        title: 'Document Review',
        summary: 'View student documents that have already been verified.',
        about:
            'Document Review shows verified student requirement files. In the current system, this page is available to Super Admins and is mainly used to open and check documents that are already verified.',
        audience: ['Super Admin'],
        steps: [
            'Click Document Review in the left menu.',
            'Browse the list of verified documents, newest first.',
            'Open a file securely when you need to inspect it.',
            'Use pagination to move through older documents.',
        ],
        tips: [
            'This page focuses on verified documents.',
            'If a student still needs to submit files, they do that from the student Requirements page.',
        ],
    },
    {
        id: 'staff-applications',
        title: 'Applications',
        summary: 'Review new work-study applicants and move them through the process.',
        about:
            'Applications (Applicant Sign-ups) is the hiring pipeline. WSPO staff can review applicants, schedule interviews, advance stages, decline applications, and finalize placement. Super Admins can view website applications and documents, but cannot move stages or place students.',
        audience: ['WSPO Staff', 'Super Admin'],
        steps: [
            'Click Applications in the left menu.',
            'Search for an applicant, or hide older approved records if the list is long.',
            'Open an applicant card to read details and documents.',
            'Move the application through stages such as Interview, Training, For Result, and Approved.',
            'Schedule an interview time when the applicant reaches that stage.',
            'Decline with a clear reason if the applicant will not continue.',
            'When approved, finalize placement by creating the account and assigning an office.',
            'Use the rejected or deleted archive if you need to review older cases.',
        ],
        tips: [
            'Typical flow: Pending → Interview → Training → For Result → Approved → Assigned.',
            'You can undo a queued stage move if you change your mind before it finishes.',
            'Super Admin access here is for viewing, not processing.',
        ],
    },
    {
        id: 'staff-users',
        title: 'User Management',
        summary: 'Create, edit, or remove system accounts.',
        about:
            'User Management lets WSPO staff and Super Admins maintain accounts for students and staff. You can add users, search and filter the list, edit profiles, reset passwords, and delete accounts when needed.',
        audience: ['WSPO Staff', 'Super Admin'],
        steps: [
            'Click User Management in the left menu.',
            'Use search, role filter, and office/department filter to find an account.',
            'Click Add User, fill in the required fields, then save.',
            'Copy the new credentials when the system shows them, and share them securely.',
            'Open Edit to update profile details or reset a password.',
            'Delete an account only when you are sure it should be removed.',
        ],
        tips: [
            'Student accounts need complete profile fields such as student ID, course, year level, and assigned office.',
            'Some accounts can only be changed by a Super Admin.',
            'Deleting a user is permanent, so double-check before confirming.',
        ],
    },
    {
        id: 'staff-offices',
        title: 'Offices',
        summary: 'View office assignments and manage the office list.',
        about:
            'Offices (Office Directory) shows each office with student and supervisor counts. Clicking an office opens a breakdown of who is assigned there. WSPO staff can add and edit offices. Super Admins can also delete an office that is not in use.',
        audience: ['WSPO Staff', 'Super Admin'],
        steps: [
            'Click Offices in the left menu.',
            'Search for an office by name.',
            'Click an office to see its supervisors, students, and related requests.',
            'WSPO staff and Super Admins can add a new office with a name and abbreviation.',
            'WSPO staff and Super Admins can edit an office inline, then save or cancel.',
            'Super Admins can delete an office only when it is not in use.',
        ],
        tips: [
            'WSPO staff can add and edit offices. Deleting an office stays with the Super Admin.',
            'Do not delete an office that still has users assigned.',
        ],
    },
    {
        id: 'staff-analytics',
        title: 'Reports & Analytics',
        summary: 'View program totals and export reports.',
        about:
            'Reports & Analytics shows system summary cards and department workload charts. Use it when you need a quick picture of program activity or when you need to export a report for meetings or records.',
        audience: ['WSPO Staff', 'Super Admin'],
        steps: [
            'Click Reports & Analytics in the left menu.',
            'Review the summary cards and department workload chart.',
            'Click Export CSV if you need a spreadsheet copy.',
            'Click Save PDF if you need a printable report.',
            'Reload the page if the charts fail to load.',
        ],
        tips: [
            'This page is for reporting only. It does not edit student records.',
            'If a number looks unusual, confirm it in Timesheets or Hours Rendered.',
        ],
    },
    {
        id: 'staff-hours-rendered',
        title: 'Hours Rendered',
        summary: 'Review duty hours, rates, and activity records for a date range.',
        about:
            'Staff Hours Rendered shows student hour totals for the dates you choose. You can select specific students, everyone in a year level, or both, and also narrow by department or course. It also shows year-level breakdowns, activity details, and Extra Hours requests. Students may work 20 hours/week by default, up to 25 with a signed Extra Hours letter, and at most 100 hours/month. WSPO staff can manage activities and attendance corrections. Super Admins can review the board in read-only mode.',
        audience: ['WSPO Staff', 'Super Admin'],
        steps: [
            'Click Hours Rendered in the left menu.',
            'Pick a month, or set From and To dates. Select a year level to include that whole cohort, check specific students, or use both. Department and course can narrow the list further. The tables and the printed summary follow that selection.',
            'Check the hourly rate used for peso estimates. Only a Super Admin can change it.',
            'Review Extra Hours letters and approve or decline permission to work up to 25 hours/week for the covered period.',
            'Review the year-level breakdown and print a summary when needed.',
            'Expand activity rows to inspect details.',
            'When your role allows it, mark attendance, correct times, remove an activity, or mark unmarked students absent.',
        ],
        tips: [
            'Super Admin access is read-only on this board, except the hourly rate.',
            'Only a Super Admin can change the hourly rate. Other roles see the saved rate.',
            'Activity tools may depend on your office permissions.',
            'Share hour reports only through approved channels.',
            'Adding activity hours that would push a student past weekly or monthly limits is blocked.',
        ],
    },
    {
        id: 'staff-audit',
        title: 'Audit Trail',
        summary: 'Check login history and important system actions.',
        about:
            'Audit Trail is a history log of important actions in the system, including authentication and admin activity. Use it when you need to investigate what happened, who did it, and when.',
        audience: ['WSPO Staff', 'Super Admin'],
        steps: [
            'Click Audit Trail in the left menu.',
            'Search by admin or account name if you know who to check.',
            'Filter by action category, such as authentication or other system actions.',
            'Open a log breakdown for more detail.',
            'Open any linked document if the log points to one.',
            'Use pagination to move through older records.',
        ],
        tips: [
            'Logs cannot be edited or deleted from this page.',
            'Treat audit information as private operational data.',
        ],
    },
    {
        id: 'staff-messages',
        title: 'Messages',
        summary: 'Chat with students, supervisors, and other staff.',
        about:
            'Messages supports direct and group chats for any signed-in WoSPIS account. Receipts progress from Sent → Delivered (inbox received) → Seen (thread opened). The bottom-right chat button opens the same conversations in a floating window on any page.',
        audience: ['Supervisor', 'WSPO Staff', 'Super Admin'],
        steps: [
            'Click Messages in the left menu, or tap the bottom-right chat button to message someone without leaving the current page.',
            'Search the inbox, tap New Message on mobile to pick a recipient, or create a group chat on desktop.',
            'Type your reply and press Enter or click Send.',
            'Archive chats you want out of the way, restore them from Archived, or delete a chat for yourself only.',
            'Click a New Message notification to return to this page.',
        ],
        tips: [
            'Direct chats stay private between the two people; group chats notify every member.',
            'Online indicators light up while someone is signed in anywhere in WoSPIS, not only when Messages is open.',
        ],
    },
    {
        id: 'staff-settings',
        title: 'Profile Settings',
        summary: 'Update your name, phone number, photo, or password.',
        about:
            'Profile Settings is your personal account page as a staff user. Unlike the student settings page, you can usually edit your name and phone number here, plus your photo and password.',
        audience: ['Supervisor', 'WSPO Staff', 'Super Admin'],
        steps: [
            'Click Profile Settings in the left menu, or click your photo at the top right.',
            'Update your name or phone number.',
            'Upload, crop, or remove your profile photo.',
            'Leave the password fields blank if you do not want to change your password.',
            'To change your password, enter your current password, then enter the new password twice.',
            'Click Save Profile and wait for the success message.',
        ],
        tips: [
            'Saving profile details and changing your password can be done on the same page.',
            'If save fails, check that required fields are filled and try again.',
        ],
    },
    {
        id: 'shared-password',
        title: 'Password & first login',
        summary: 'How to sign in safely and reset your password.',
        about:
            'WoSPIS may ask you to change your password the first time you sign in. This protects your account. You can also reset a forgotten password from the login page without needing someone to open the system for you.',
        audience: ['all'],
        steps: [
            'Sign in with the username and password given to you. Password is the default. Email code is a second option: if the account has an email, WoSPIS sends an 8-digit code. Accounts with no email, especially usernames that start with FCU-, keep using a password and are asked to add an email and personal information in Settings.',
            'If the system asks for a new password, create one that only you know.',
            'Enter the new password carefully, then confirm it.',
            'After saving, continue into your Dashboard or the page you need.',
            'If you forget your password later, click Forgot Password on the login page and follow the email instructions.',
        ],
        tips: [
            'Never share your username or password with anyone.',
            'Choose a password you do not use on other websites.',
            'Sign out when you finish using a shared computer.',
        ],
    },
];

function matchesAudience(topic: HelpTopic, role: string): boolean {
    if (topic.audience.includes('all')) return true;
    if (role === 'Super Admin') {
        return (
            topic.audience.includes('Super Admin') ||
            topic.audience.includes('WSPO Staff') ||
            topic.audience.includes('Supervisor')
        );
    }
    if (role === 'WSPO Staff') {
        return topic.audience.includes('WSPO Staff') || topic.audience.includes('Supervisor');
    }
    if (role === 'Department Secretary') {
        return topic.audience.includes('Department Secretary');
    }
    if (role === 'Immediate Supervisor') {
        return topic.audience.includes('Immediate Supervisor');
    }
    return topic.audience.includes(role as HelpAudience);
}

interface HelpPageProps {
    userRole?: string | null;
}

const HelpPage = ({ userRole }: HelpPageProps) => {
    const role = userRole || localStorage.getItem('user_role') || 'Student';
    const reduceMotion = useReducedMotion();
    const [query, setQuery] = useState('');
    const [openId, setOpenId] = useState<string | null>(null);

    const topics = useMemo(() => {
        const normalized = query.trim().toLowerCase();
        return HELP_TOPICS.filter((topic) => {
            if (!matchesAudience(topic, role)) return false;
            if (!normalized) return true;
            const haystack = [
                topic.title,
                topic.summary,
                topic.about,
                ...topic.steps,
                ...(topic.tips ?? []),
            ]
                .join(' ')
                .toLowerCase();
            return haystack.includes(normalized);
        });
    }, [query, role]);

    return (
        <div className="mx-auto max-w-5xl space-y-6 p-4 font-sans sm:p-8">
            {/* OBSIDIAN HELP CENTER HERO + INTEGRATED SEARCH */}
            <motion.header
                initial={reduceMotion ? false : { opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="relative overflow-hidden rounded-[2rem] border border-slate-800 bg-slate-950 p-6 text-white shadow-2xl shadow-slate-900/20 sm:p-8"
            >
                <div
                    className="pointer-events-none absolute inset-0 opacity-20"
                    style={{
                        backgroundImage: 'radial-gradient(rgba(148,163,184,0.4) 1px, transparent 1px)',
                        backgroundSize: '20px 20px',
                    }}
                    aria-hidden="true"
                />
                <div
                    className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-blue-600/25 blur-3xl"
                    aria-hidden="true"
                />
                <div
                    className="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl"
                    aria-hidden="true"
                />

                <div className="relative z-10 space-y-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/25 bg-blue-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-blue-300">
                                    <BookOpen className="h-3.5 w-3.5 text-blue-400" />
                                    Knowledge Base
                                </span>
                                {role && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-bold text-slate-200">
                                        <Sparkles className="h-3 w-3 text-emerald-400" />
                                        {role} Guides
                                    </span>
                                )}
                            </div>
                            <h1 className="mt-3.5 text-3xl font-black tracking-tight text-white sm:text-4xl">
                                Help &amp; Guides
                            </h1>
                            <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed text-slate-300">
                                Browse step-by-step guides for every feature available to your account{role ? ` (${role})` : ''}.
                            </p>
                        </div>

                        <div className="shrink-0 self-start rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 backdrop-blur-xl sm:self-auto">
                            <p className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                Available Topics
                            </p>
                            <p className="mt-0.5 font-mono text-2xl font-black tabular-nums text-white">
                                {topics.length}
                            </p>
                        </div>
                    </div>

                    {/* Frosted Search Input */}
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search guides, e.g. QR, schedule, DTR, password…"
                            className="w-full rounded-2xl border border-white/15 bg-white/10 py-3.5 pl-11 pr-11 text-sm font-semibold text-white backdrop-blur-md outline-none transition placeholder:font-medium placeholder:text-slate-400 focus:border-blue-400 focus:bg-white/15 focus:ring-2 focus:ring-blue-400/30"
                        />
                        {query.trim() && (
                            <button
                                type="button"
                                onClick={() => setQuery('')}
                                className="absolute right-3 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg bg-white/10 text-slate-300 transition hover:bg-white/20 hover:text-white"
                                aria-label="Clear search"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                </div>
            </motion.header>

            {/* TOPICS ACCORDION */}
            <div className="space-y-3.5">
                {topics.length === 0 ? (
                    <div className="rounded-[1.75rem] border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
                        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                            <CircleHelp className="h-7 w-7" />
                        </div>
                        <p className="text-base font-extrabold text-slate-700">No topics found</p>
                        <p className="mt-1 text-xs font-medium text-slate-400">
                            Try another keyword like &ldquo;schedule&rdquo;, &ldquo;QR&rdquo;, or &ldquo;password&rdquo;.
                        </p>
                        {query.trim() && (
                            <button
                                type="button"
                                onClick={() => setQuery('')}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-blue-600"
                            >
                                Clear search
                            </button>
                        )}
                    </div>
                ) : (
                    topics.map((topic, index) => {
                        const isOpen = openId === topic.id;
                        return (
                            <motion.article
                                key={topic.id}
                                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                    delay: reduceMotion ? 0 : Math.min(index * 0.025, 0.2),
                                    duration: reduceMotion ? 0 : 0.3,
                                }}
                                className={`overflow-hidden rounded-[1.75rem] border bg-white shadow-sm transition-all ${
                                    isOpen
                                        ? 'border-blue-200 ring-1 ring-blue-100'
                                        : 'border-slate-200/90 hover:border-slate-300'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => setOpenId(isOpen ? null : topic.id)}
                                    className="flex w-full items-start justify-between gap-4 px-6 py-5 text-left transition hover:bg-slate-50/70"
                                    aria-expanded={isOpen}
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <h2 className="text-base font-black tracking-tight text-slate-900">
                                                {topic.title}
                                            </h2>
                                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                                                {topic.steps.length} steps
                                            </span>
                                        </div>
                                        <p className="mt-1 text-sm font-medium text-slate-500">{topic.summary}</p>
                                    </div>

                                    <span
                                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all ${
                                            isOpen
                                                ? 'border-blue-200 bg-blue-50 text-blue-600'
                                                : 'border-slate-200 bg-slate-50 text-slate-400'
                                        }`}
                                    >
                                        <ChevronDown
                                            className={`h-4 w-4 transition-transform duration-200 ${
                                                isOpen ? 'rotate-180' : ''
                                            }`}
                                            aria-hidden="true"
                                        />
                                    </span>
                                </button>

                                <AnimatePresence initial={false}>
                                    {isOpen && (
                                        <motion.div
                                            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
                                            animate={{ height: 'auto', opacity: 1 }}
                                            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                                            transition={{ duration: reduceMotion ? 0 : 0.22 }}
                                            className="overflow-hidden border-t border-slate-100 bg-slate-50/40"
                                        >
                                            <div className="space-y-6 px-6 py-6">
                                                {/* About Section */}
                                                <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
                                                    <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                                                        <Info className="h-3.5 w-3.5 text-blue-600" />
                                                        What this is
                                                    </p>
                                                    <p className="mt-2 text-sm font-medium leading-relaxed text-slate-600">
                                                        {topic.about}
                                                    </p>
                                                </section>

                                                {/* Step-by-Step Section */}
                                                <section>
                                                    <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                                                        <ListOrdered className="h-4 w-4 text-blue-600" />
                                                        How to use it
                                                    </p>
                                                    <ol className="mt-3.5 space-y-3">
                                                        {topic.steps.map((step, stepIndex) => (
                                                            <li
                                                                key={stepIndex}
                                                                className="flex items-start gap-3.5 rounded-2xl border border-slate-200/70 bg-white p-3.5 text-sm font-medium leading-relaxed text-slate-700 shadow-2xs"
                                                            >
                                                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-900 font-mono text-xs font-black text-white">
                                                                    {stepIndex + 1}
                                                                </span>
                                                                <span className="pt-0.5">{step}</span>
                                                            </li>
                                                        ))}
                                                    </ol>
                                                </section>

                                                {/* Tips Callout */}
                                                {topic.tips && topic.tips.length > 0 && (
                                                    <section className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-4 sm:p-5">
                                                        <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-widest text-amber-800">
                                                            <Lightbulb className="h-4 w-4 text-amber-600" />
                                                            Good to know
                                                        </p>
                                                        <ul className="mt-3 space-y-2">
                                                            {topic.tips.map((tip, tipIndex) => (
                                                                <li
                                                                    key={tipIndex}
                                                                    className="flex items-start gap-2.5 text-xs font-semibold leading-relaxed text-amber-950 sm:text-sm"
                                                                >
                                                                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                                                    <span>{tip}</span>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </section>
                                                )}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </motion.article>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default HelpPage;