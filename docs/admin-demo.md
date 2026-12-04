# EDULINK officer demo

From `frontend`, run `npm.cmd ci` and `npm.cmd run dev`. Open [T&P Officer Sign In](http://localhost:5173/officer/login). Expand **T&P Officer demo credentials** and choose **Sign in with T&P Officer demo account**. Sign out first if a different role is active.

| # | Screen | Acceptance action |
|---|---|---|
| 1 | `/officer/cohorts` | Switch college and filter by branch and batch. Inspect verified coverage, mock scores, weak topics and before/after results. Export a filtered cohort workbook. |
| 2 | `/officer/demand` | Analyze the sample postings, compare Docker demand to verified coverage, and record a training intervention. |
| 3 | `/officer/forecast` | Approve a support proposal in Governance, then assign a mentor to the newly approved student. |
| 4 | `/officer/mock` | Save the practice-drive format, add and edit a question, archive it, approve a role interview draft, and open a student report. |
| 5 | `/officer/mailing` | Edit the invitation, select a company, inspect recipients, simulate sending, and record a simulated reply. |
| 6 | `/officer/drives` | Open the sample company email and queue the suggested slot. Try the occupied slot in Governance, change it, then find the confirmed slot on the calendar. |
| 7 | `/officer/rules` | Publish a new minimum marks rule and inspect version 1. Override a student appeal with a reason and check that the original failure remains visible. |
| 8 | `/officer/access` and `/recruiter` | Approve the Cobalt campus-drive grant. Search verified SQL, inspect the supporting evidence, and propose a shortlist. |
| 9 | `/officer/reviews` | Review the shortlist, scheduling, eligibility and forecast proposals. Check the stored reason, actor, timestamp and linked audit event. |
| 10 | `/officer/reports#fairness` | Compare shortlist and selection outcomes by group and inspect the 0.80 comparison threshold. Review a fairness alert in Governance. |
| 11 | `/officer/reports#exports` | Filter the accreditation report and download the PDF with scope, period, salaries, placement and higher-study outcomes. |
| 12 | All officer routes | Switch between Northbridge and Lakeview to check scoped KPIs, queues and calendar data. Department narrows student records. University displays both college workspaces and combines their cohorts in reports. |

The portal uses fictional records and tab-local state. Agent analysis, forecasts, interview generation, mail delivery and recruiter grants are simulations. Role permissions, database tenant isolation, persistent auditing and privacy enforcement belong to the backend phase.
