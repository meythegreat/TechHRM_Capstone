# CHAPTER IV

# SYSTEM IMPLEMENTATION RESULTS AND DISCUSSION

## 4.1 System Overview

TechHRM is a web and mobile information system developed for the Work Study Program Office (WSPO) of Filamer Christian University, Inc. The system supports the management of working-student activities from application and placement through scheduling, attendance recording, hour monitoring, supervision, and reporting. It was designed to reduce the dependence on fragmented manual processes and to provide WSPO personnel, department or office supervisors, and working students with role-appropriate access to current program information.

The web application provides the primary administrative interface, while the companion mobile application gives working students and authorized personnel access to relevant functions through mobile devices. TechHRM distinguishes the roles of Working Student, Supervisor, WSPO Staff, and Super Admin. This role-based arrangement limits access to functions and records according to the responsibility of each user.

The system includes the following principal capabilities:

- online working-student application submission and application-status tracking;
- review, placement, and office or department assignment of qualified applicants;
- work and class schedule management, including schedule-change requests;
- attendance recording through clock-in and clock-out, secure QR code or passcode methods, and supervisor review;
- monitoring of rendered hours, hour limits, extra-hours requests, and work-hour assessment records;
- management of working-student conduct, performance reviews, awards, and appeals;
- notifications, activity logs, and role-specific dashboards; and
- reports and analytics, including attendance export.

**Figure 1. Overall workflow of TechHRM.**

*[Insert a workflow diagram showing: Applicant/Working Student → application and placement → schedule assignment → attendance and rendered hours → supervisor/WSPO review → records, reports, and notifications.]*

## 4.2 System Architecture

TechHRM follows a client-server architecture. The presentation layer consists of a React and TypeScript web application and a Flutter mobile application. These clients communicate with a Laravel-based backend through authenticated application programming interface (API) endpoints. The deployed backend is hosted on Render, which provides the online service environment for the application. The backend implements the business rules for authentication, role-based authorization, application processing, attendance, schedules, hour limits, compliance records, notifications, and reporting. The data layer stores the operational records required by these services in a relational database.

This separation enables the web and mobile clients to use the same core business services while presenting interfaces appropriate to their users. Authentication is enforced for protected services, and access to sensitive actions is further controlled by user role. For example, working students can access their own schedules, attendance, and records, while supervisory and WSPO functions are restricted to authorized personnel.

**Figure 2. TechHRM client-server architecture.**

*[Insert an architecture diagram: Web Client (React/Vite) and Mobile Client (Flutter) → Laravel REST API deployed on Render / authentication / business services → relational database. Add notification and secure-file services if shown in the final diagram.]*

## 4.3 Database Design

TechHRM uses a relational database to maintain linked records for users, applications, profiles, office assignments, schedules, attendance, notifications, compliance, rendered-hour activities, and related approvals. The database design associates working-student records with the personnel, office or department, schedules, and attendance entries involved in their program participation. This organization supports traceability of transactions and controlled retrieval of information for each user role.

Key data entities implemented in the system include Users, User Profiles, Applications, Application Documents, Offices, Departments, Schedules, Attendances, Notifications, Requirements, Activity Logs, Disciplinary Records, Work-Hour Assessment Records, Rendered Hour Events, Hour-Limit Approvals, Extra-Hours Requests, and Push Subscriptions.

**Figure 3. Entity-relationship diagram of TechHRM.**

*[Insert the final ERD. Ensure that it identifies primary keys, foreign keys, and the relationships among Users, Profiles, Applications, Schedules, Attendances, Offices/Departments, and hour or compliance records.]*

## 4.4 System Modules and Functionalities

Each module below should be supported in the final manuscript by a properly numbered figure or interface sample. The accompanying text should identify the task performed, the authorized user, and the specific study objective supported by the module.

### 4.4.1 User and Access Management Module

The User and Access Management Module supports account authentication, profile maintenance, password changes, avatar management, and role-based access control. The implemented roles are Working Student, Supervisor, WSPO Staff, and Super Admin. The module ensures that users can access only the functions appropriate to their responsibilities.

*[Insert Figure [n]. User login and role-based dashboard. Explain how controlled access supports the objective on secure and organized Work Study Program management.]*

### 4.4.2 Application and Placement Module

The Application and Placement Module enables prospective working students to submit an application and track its status. Authorized WSPO personnel can review applications, schedule interviews, manage application status, generate official forms, identify matching suggestions, and assign accepted students to an office or department. The module also supports notifications related to placement.

*[Insert Figure [n]. Application and placement interface. Explain how the module supports the objective concerning application processing and student placement.]*

### 4.4.3 Schedule Management Module

The Schedule Management Module maintains work and class schedules. Authorized WSPO personnel can create, update, and remove schedules, while working students can view their schedules and request changes. Supervisors can view schedules related to their department or office and may submit staffing requests when additional working students are needed.

*[Insert Figure [n]. Schedule management interface. Explain how the module supports organized duty assignment and schedule coordination.]*

### 4.4.4 Attendance and Hours Management Module

The Attendance and Hours Management Module records working-student attendance through clock-in and clock-out functions. It supports secure attendance methods, including QR code and passcode mechanisms, attendance review, time correction, anomaly monitoring, and attendance history. The module also provides rendered-hours summaries, hour-limit monitoring, extension requests, extra-hours approval processes, and attendance export.

*[Insert Figure [n]. Attendance and hours interface. Explain how the module supports accurate attendance recording and hours monitoring.]*

### 4.4.5 Supervision, Conduct, and Performance Module

The Supervision, Conduct, and Performance Module supports the recording and management of disciplinary cases, performance reviews, awards, and appeals. Access is restricted according to the role and assigned office or department of the authorized personnel. This module helps WSPO and supervisors document official working-student records and related decisions.

*[Insert Figure [n]. Conduct or performance interface. Explain how the module supports authorized record management and supervision.]*

### 4.4.6 Notifications, Records, and Analytics Module

The system provides role-appropriate notifications for relevant events, such as placement, scheduling, and actions requiring review. It also maintains activity logs and provides dashboards, work-hour assessment records, and analytics functions. Authorized users can review records and export attendance data for program monitoring and reporting.

*[Insert Figure [n]. Dashboard, notification, or analytics interface. Explain how the module supports timely monitoring and reporting.]*

**Table 1. Suggested screenshots for the System Modules and Functionalities section.**

| Module | Recommended screenshot(s) | What the caption should demonstrate |
| --- | --- | --- |
| Application and Placement | Public application form; WSPO application manager | Submission, review, status update, and placement |
| Schedule Management | Working-student schedule; schedule-management screen | Viewing, assigning, and requesting schedule changes |
| Attendance and Hours | Attendance hub; QR/passcode screen; rendered-hours view | Clocking in/out and monitoring hours |
| Supervision and Conduct | Conduct or performance screen | Recording cases, performance, awards, or appeals |
| Analytics and Records | Dashboard; attendance export/report screen | Monitoring summaries and retrieving records |

## 4.5 User Interface Design

The TechHRM interfaces are organized around role-specific tasks to reduce unnecessary navigation. The web application provides administrative and supervisory screens for managing applications, assignments, schedules, attendance, records, and reports. The mobile application provides an accessible interface for working students and authorized staff who need to view schedules, complete attendance-related actions, or review current records while using a mobile device.

The interface uses consistent navigation, clear task labels, form validation, dashboards, and feedback messages to guide users through system processes. Screens should be presented in this section with figure numbers and brief descriptions explaining the task supported by each interface.

**Figures 4–[n]. Selected TechHRM user interfaces.**

*[Insert final, legible screenshots and a short explanation for each: login, dashboard, application, assignment, schedule, attendance, hours, conduct/performance, notification, and report screens. Use only screenshots from the final tested build.]*

## 4.6 System Testing

System testing was conducted during the TechHRM pilot-testing activity. The initial activity-attendance test began on November 8, 2026 during the fourth-year general-cleaning activity. The originally planned general assembly was affected by a citywide scheduled electricity blackout from 6:00 a.m. to 6:00 p.m. Actual pilot testing for selected offices and departments was conducted from November 9 to 13, 2026. An additional pilot-testing day was held on November 16, 2026 from 8:00 a.m. to 5:00 p.m. to continue observing and validating the system under actual program-use conditions.

The testing should verify that each function performs its intended task, that connected modules exchange data correctly, and that access restrictions are applied according to role. The final manuscript should report only observed outcomes from the test records. A test case is marked **Passed** only when the actual result matches the expected result; otherwise, record the issue, action taken, and retest result.

**Table 2. System test-case results.**

| No. | Test scenario | Expected result | Actual result | Status | Evidence/remarks |
| --- | --- | --- | --- | --- | --- |
| 1 | Submit a working-student application | Application is saved and a tracking/status response is shown | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 2 | WSPO reviews and places an applicant | Status and office/department assignment are saved; relevant users are notified | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 3 | View and manage a work schedule | Authorized user can create/update the schedule; student sees the assigned schedule | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 4 | Record attendance through the selected pilot method | Valid attendance is recorded and visible to authorized reviewers | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 5 | Attempt attendance with an invalid or expired code | System rejects the attempt and does not create an invalid record | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 6 | Review or approve attendance | Authorized supervisor/WSPO user can review the appropriate record | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 7 | Monitor rendered hours and limits | System displays the correct summary and relevant limit status | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 8 | Access a restricted function with an unauthorized role | System denies access to the restricted function | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 9 | Record performance, conduct, or appeal information | Record is saved and available only to authorized users | [Fill in] | [Pass/Fail] | [Screenshot/log] |
| 10 | Export attendance data | Authorized user receives the correct export file | [Fill in] | [Pass/Fail] | [Screenshot/log] |

## 4.7 System Evaluation Results

The system evaluation uses an approved five-point Likert-scale survey to be administered through Google Forms to selected offices and departments. The proposed survey period is from 12:00 p.m. on November 14, 2026 to 3:00 p.m. on November 15, 2026. An additional pilot-testing day was held on November 16, 2026 from 8:00 a.m. to 5:00 p.m.; therefore, tallying of responses should begin only after this activity and all survey responses have been completed. The tally is scheduled for November 16–17, 2026.

The intended respondents comprise one WSPO Coordinator, nine department or office supervisors, and 31 working students, for a total of 41 participants. The participating offices and departments are CEESO, the Presidents’ Office, the Board of Trustees, the Office of the Vice President for Academic Affairs, General Services, WSPO, the College of Computer Studies, the College of Business and Accountancy, and the College of Criminal Justice Education.

The questionnaire begins with optional and role-identification profile items. It then presents one role-specific Functional Suitability block: Working Students, Department Supervisors, or WSPO Staff. All respondents answer the Usability, Reliability, and User Satisfaction blocks. The survey evaluates the following areas:

- **Functional suitability:** whether application, attendance, hours, schedule, and records functions work as expected;
- **Usability:** whether the system is easy to learn and use;
- **Reliability:** whether records remain correct and the system remains available; and
- **User satisfaction:** whether respondents would continue using the system for Work Study Program duties.

**Important:** No evaluation finding or weighted mean should be stated until the 41 responses have been tallied. Insert the approved verbal interpretation for the five-point scale used in the Google Form before finalizing this subsection.

**Table 3. Planned distribution of evaluation respondents.**

| Respondent group | Number | Coverage |
| --- | ---: | --- |
| WSPO Coordinator | 1 | WSPO |
| Department/Office Supervisors | 9 | CEESO, Presidents’ Office, Board of Trustees, VP-Academic Affairs, General Services, WSPO, CCS, CBA, CCJE |
| Working Students | 31 | CEESO (3), Presidents’ Office (5), Board of Trustees (2), VP-Academic Affairs (2), General Services (3), WSPO (1), CCS (7), CBA (4), CCJE (4) |
| **Total** | **41** | Selected pilot offices and departments |

**Table 4. Approved five-point Likert-scale interpretation.**

| Scale | Response | Interpretation |
| ---: | --- | --- |
| 5 | Strongly Agree | Highest level of agreement |
| 4 | Agree | Agreement |
| 3 | Neutral | Neither agree nor disagree |
| 2 | Disagree | Disagreement |
| 1 | Strongly Disagree | Lowest level of agreement |

**Table 5. Distribution of approved evaluation statements.**

| Area | Respondents who answer the block | Number of statements |
| --- | --- | ---: |
| Functional suitability - Working Students | Working Students only | 9 |
| Functional suitability - Department Supervisors | Department Supervisors only | 9 |
| Functional suitability - WSPO Staff | WSPO Staff only | 9 |
| Usability | All respondents | 10 |
| Reliability | All respondents | 8 |
| User satisfaction | All respondents | 8 |

**Table 6. Evaluation-results summary.**

| Quality area | Number of items | Weighted mean | Verbal interpretation | Rank |
| --- | ---: | ---: | --- | ---: |
| Functional suitability | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| Usability | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| Reliability | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| User satisfaction | [Fill in] | [Fill in] | [Fill in] | [Fill in] |
| **Overall** | [Fill in] | **[Fill in]** | **[Fill in]** | — |

**Table 7. Item-level evaluation results.**

| Quality area | Survey statement | Weighted mean | Verbal interpretation | Rank within area |
| --- | --- | ---: | --- | ---: |
| Functional suitability | [Copy item 1 from Google Form] | [Fill in] | [Fill in] | [Fill in] |
| Functional suitability | [Copy remaining items] | [Fill in] | [Fill in] | [Fill in] |
| Usability | [Copy each Google Form item] | [Fill in] | [Fill in] | [Fill in] |
| Reliability | [Copy each Google Form item] | [Fill in] | [Fill in] | [Fill in] |
| User satisfaction | [Copy each Google Form item] | [Fill in] | [Fill in] | [Fill in] |

Use separate Functional Suitability summaries for the three role groups; do not combine their means unless the researchers document an appropriate analysis method because each group answers a different set of nine statements. In the final text, describe the respondent count and response rate, then interpret the weighted mean for each quality area using the adopted Likert-scale interpretation. Identify the highest- and lowest-rated item or area and explain the result using evidence from the tested feature; do not merely repeat the table values. The full approved survey questionnaire is reproduced in Appendix A of this draft.

## 4.8 Discussion of Results

This section will interpret the completed test cases and survey results in relation to the study objectives. It should explain how the evaluated features supported working-student application processing, placement, scheduling, attendance, hours monitoring, records management, and supervisory coordination. The discussion must cite the actual results in Tables 2, 6, and 7 and should not introduce new data.

*Draft after tally: State the overall evaluation result, identify the highest- and lowest-rated quality area, relate the evidence to the relevant system feature, and disclose pilot-test limitations such as the selected sample and testing period. Do not claim improved efficiency, reliability, or user satisfaction without test or survey evidence.*

# CHAPTER V

# SUMMARY CONCLUSIONS AND RECOMMENDATIONS

## 5.1 Summary of the Study

This study developed TechHRM, a web and mobile information system for the Work Study Program Office of Filamer Christian University, Inc. The system was developed to support the management of working-student processes, including application and placement, schedule management, attendance recording, hours monitoring, supervision, compliance records, notifications, and reporting.

TechHRM was implemented through a React and TypeScript web client, a Flutter mobile client, and a Laravel backend deployed on Render that provides authenticated, role-based services connected to a relational database. The implemented roles include Working Student, Supervisor, WSPO Staff, and Super Admin.

The study followed **[insert the research design and development methodology stated in Chapter 3]**. Its objectives were to **[insert the approved general objective]** and to **[list or summarize the specific objectives from Chapter 1]**. This information must match Chapters 1 and 3 exactly; it should not be reconstructed from Chapter 4.

Pilot testing began with group-activity attendance on November 8, 2026 and continued in selected offices and departments from November 9 to 13, 2026. The planned evaluation uses a five-point Likert-scale survey of 41 intended respondents: one WSPO Coordinator, nine department or office supervisors, and 31 working students. The evaluation focuses on functional suitability, usability, reliability, and user satisfaction.

*[After tallying, add one concise paragraph stating the final testing status and the overall weighted mean, without repeating the full table.]*

## 5.2 Conclusions

The following conclusions should be finalized only after the system-test records and survey results have been completed. Each conclusion must correspond to one specific objective in Chapter 1 and must cite the applicable evidence from Chapter 4.

| Specific objective from Chapter 1 | Conclusion supported by Chapter 4 evidence |
| --- | --- |
| [Objective 1] | TechHRM implemented an integrated set of functions for the Work Study Program, including application and placement, scheduling, attendance, hours monitoring, records management, and reporting. [Cite the relevant test cases.] |
| [Objective 2] | The role-based design differentiated functions available to working students, supervisors, WSPO staff, and super administrators. [Cite the relevant test cases.] |
| [Objective 3] | [Write a conclusion supported by the finalized system-test result.] |
| [Objective 4] | [Write a conclusion supported by the weighted means for the relevant evaluation areas.] |
| [Objective 5, if applicable] | [State whether the objective was achieved, using the adopted rating interpretation.] |

The concluding paragraph should state TechHRM’s overall contribution to information technology or computer studies in the context of Work Study Program management, without introducing claims that are not supported by the findings.

## 5.3 Recommendations

### 5.3.1 System Improvements

1. Continue refining the user interface based on the lowest-rated survey items and issues observed during the pilot test.
2. Add or enhance dashboards and reports that help WSPO and supervisors monitor assignment status, attendance, hour limits, and unresolved requests.
3. Continue strengthening access controls, audit logs, backups, and recovery procedures for records that contain personal and program information.
4. Consider additional integrations or automation only after validating their compatibility with institutional procedures and data-protection requirements.

### 5.3.2 Implementation Recommendations

1. Conduct an orientation and hands-on training session for working students, supervisors, and WSPO personnel before wider deployment.
2. Use a phased rollout beginning with the offices included in the pilot, then expand after documented issues have been corrected and retested.
3. Establish a defined process for account creation, role assignment, data correction, schedule changes, attendance exceptions, and user support.
4. Maintain a backup and access-review schedule to protect operational records and ensure that only authorized personnel retain access.

### 5.3.3 Recommendations for Future Researchers

1. Evaluate TechHRM with a larger and more diverse group of offices and working students over a longer period.
2. Compare processing time, record completeness, and error rates before and after deployment using documented baseline measures.
3. Study the usability and reliability of the web and mobile interfaces separately to identify platform-specific improvements.
4. Investigate enhancements such as more advanced analytics, controlled notification workflows, and additional integrations based on demonstrated institutional needs.

# APPENDIX A

# TECHHRM PILOT TESTING SURVEY QUESTIONNAIRE

**Directions.** Use a five-point scale for every statement: **1 - Strongly Disagree, 2 - Disagree, 3 - Neutral, 4 - Agree, and 5 - Strongly Agree.** Ask the profile items first, then show only the Functional Suitability block that matches the respondent's role. All respondents answer the Usability, Reliability, and User Satisfaction blocks.

## A Profile

- Name (optional)
- Role during the November 9-13 pilot: Working Student; Department Supervisor; or WSPO Staff
- Department or office: President's Office; CEESO; General Services; VP - Academics; or other department/office
- I used TechHRM during the pilot week: Yes or No
- Device used most often: Computer or Phone

## B Functional Suitability Working Students

1. I was able to clock in and clock out on Attendance / DTR using the passcode or QR code.
2. The time recorded on my DTR matched the duty I rendered.
3. Hours Rendered showed my duty hours clearly.
4. My Schedule showed the correct shift and assigned office.
5. I could check my requirements or application status when I needed to.
6. The dashboard showed my hours progress, assigned office, and upcoming shifts.
7. I could tell how close I was to the weekly and monthly hour limits.
8. My disciplinary record, if any, was visible and understandable.
9. Activity attendance, such as cleaning or assembly, could be recorded separately from my regular duty.

## B Functional Suitability Department Supervisors

1. I could monitor student attendance from the Attendance Hub.
2. The passcode or QR code let students in my office record their time.
3. Student schedules for my office were accurate.
4. I could review timesheets or hours for the students I supervise.
5. I could view or record a compliance item when a case needed it.
6. I could see which students were timed in during the duty period.
7. I could accept or reject an attendance entry when a record needed checking.
8. Hours shown for my students matched the duty I observed.
9. I could tell which students were assigned to my office.

## B Functional Suitability WSPO Staff

1. I could track applications and student placement in TechHRM.
2. I could review timesheets and hours rendered for the pilot period.
3. I could check schedules and office assignments.
4. Student and supervisor records were complete enough to do my work.
5. Reports and records reflected what happened during the pilot week.
6. I could review submitted requirements and documents.
7. I could manage user accounts for the people included in the pilot.
8. Office assignments matched the departments that hosted students.
9. I could trace a record when a student, supervisor, or hours entry needed checking.

## C Usability All Respondents

1. I learned the tasks for my role without extended training.
2. Menu labels matched the task I was trying to do.
3. I finished my usual task in a few steps.
4. I could find the page I needed from the dashboard or menu.
5. On-screen prompts were clear when I had to correct an entry.
6. The screen was readable on the device I used.
7. Buttons and fields were easy to tap or click.
8. I knew when an action had succeeded.
9. The Help page explained the task I was doing.
10. I could move between related pages, such as attendance and hours, without getting lost.

## D Reliability All Respondents

1. TechHRM was available when I needed it during the pilot.
2. Entries were saved after I submitted them.
3. Records I opened again were still correct.
4. Pages loaded quickly enough for duty use.
5. I was able to sign in with my account during the pilot.
6. The same record stayed consistent when I viewed it on another page.
7. A failed or repeated action did not create a duplicate record.
8. I could continue my task after a short interruption, such as switching apps or refreshing the page.

## E User Satisfaction All Respondents

1. TechHRM supports the Working Students Program task I do.
2. I am satisfied with TechHRM based on this pilot.
3. I am willing to continue using TechHRM after the pilot.
4. I would recommend TechHRM to others in my office.
5. I trust the attendance and hours stored in TechHRM.
6. The pilot week was enough for me to judge the system for my role.
7. TechHRM made my Working Students Program task easier to complete.
8. I am comfortable using TechHRM for official duty records.

## F Optional Comments

1. What should be changed before TechHRM is used beyond the pilot?
2. Which part of TechHRM was most useful for your role during the pilot?
