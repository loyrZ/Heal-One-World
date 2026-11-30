# Blog storage and API

Approved volunteers, instructors, and administrators may contribute. Instructors and approved volunteers submit posts for admin review. The server takes ownership and reviewer IDs from the application identity. Only administrators can use review and management routes.

Posts begin as drafts. A contributor can save changes to their own draft, rejected, or approved post and submit a draft for review. Pending posts are locked for contributors while an administrator reviews them. Administrators can publish their own saved drafts directly. The publish action records the author as the reviewer and saves the approved version in the same write. A rejection records feedback. Approval checks the revision the reviewer saw and copies the title, summary, article content, and cover image path into the published fields in one write.

The working fields and the published fields have separate lifecycles. Draft edits and rejected reviews do not change an earlier publication. Unpublishing clears the public snapshot. To publish the post again, save a revision, submit it, and approve it. Deleting removes the row and its snapshot.

Title, summary, and article content are plain text. Render them as React text children or assign them to textContent. Use CSS white-space: pre-wrap if you need to preserve paragraph breaks. Public endpoints select the published content and require `published_at` to be set. Articles also include the author’s display name. Each request reads the current saved publication, so unpublishing or deleting a post hides it from the public API immediately.

Base path is /api/blog-posts. Successful draft updates, admin review decisions, unpublishing, and deletion return 204. Submission returns 200 with status `pending` for approved volunteers and instructors or `approved` for administrators. Invalid input returns 400. Missing or unowned records return 404. A stale revision or invalid state transition returns 409.

| Method and path | Access | Request |
| --- | --- | --- |
| GET /public | Anyone | Lists published post summaries and dates |
| GET /public/:publicId | Anyone | Reads a published article using its public ID or returns 404 |
| GET /mine | Contributor | Lists their own posts and review status |
| POST /mine | Contributor | title, summary, content, optional coverImageUrl |
| PUT /mine/:id | Owner | title, summary, content, optional coverImageUrl |
| POST /mine/:id/submit | Owner | No body |
| GET /admin | Administrator | Lists submitted posts and published versions, with pending items first |
| POST /admin/:id/review | Administrator | revision, decision (approve or reject), feedback required for rejection |
| POST /admin/:id/unpublish | Administrator | No body |
| DELETE /admin/:id | Administrator | No body |

## Contributor workflow

Volunteers and instructors open **My blog posts** from the volunteer dashboard. Administrators open **Blog** from the admin dashboard, then select **Write a post** to open the editor inside the admin layout. Use **New post** to write a draft or **Edit post** to revise a saved post. Optionally add a cover image using an existing site image such as `/images/awareness-festival.png`. Clear the path to remove the image in the next approved revision. Save the draft, then submit it for review. Administrators use **Publish post** to publish a saved draft immediately. Posts awaiting review are read-only. If a post is rejected, review the feedback before saving and submitting a revision. The previous published version stays live while your revision is in review.

## Administrator workflow

Open **Blog** in the admin sidebar. Select a submission to read the article, check its publication and review history, and approve it or send feedback. The queue only shows a previously published version when the contributor has a private draft. Use the confirmation dialog to unpublish or delete a post. The public pages at `/blog` and `/blog/:publicId` use the read endpoints above. Older `/blog.html` links redirect to the listing.

## Database rollout

Fresh databases include this table through the existing loader. For an existing database, apply [004_blog_posts.sql](../migrations/004_blog_posts.sql) after the users table exists and before using the blog API. Verify the deployment on a disposable MySQL database first. Coordinate shared database changes with the team. The migration creates a table and does not change existing rows. If application code is rolled back, leave the table in place so submitted posts are preserved.

For a database that already has the original blog table, run `node migrations/005_blog_public_ids.js` before starting the new code. Run it after stopping versions of the app that do not assign public IDs. It adds an indexed public ID and fills in missing IDs on existing posts. A repeated run preserves all assigned URLs. If the app is rolled back and older code creates posts, rerun the migration before restoring the new version.

For a database that already has the original `blog_posts` table, apply [006_blog_cover_images.sql](../migrations/006_blog_cover_images.sql) after the public ID migration. Existing posts begin with no cover image. Both new columns are nullable.
