# Blog storage and API

A signed-in application user with verified identity and a valid permission record may contribute. The server takes ownership and reviewer IDs from the application identity. Only administrators can use review and management routes.

Posts begin as drafts. A contributor can save changes to their own draft, rejected, or approved post and submit a draft for review. Pending posts are locked for contributors while an administrator reviews them. A rejection records feedback. Approval checks the revision the reviewer saw and copies the title, summary, and content into the published fields in one write.

The working fields and the published fields have separate lifecycles. Draft edits and rejected reviews do not change an earlier publication. Unpublishing clears the public snapshot. To publish the post again, save a revision, submit it, and approve it. Deleting removes the row and its snapshot.

Title, summary, and article content are plain text. Render them as React text children or assign them to textContent. Use CSS white-space: pre-wrap if you need to preserve paragraph breaks. The public blog should select only the published fields and require published_at to be set.

Base path is /api/blog-posts. Successful updates, review decisions, unpublishing, and deletion return 204. Invalid input returns 400. Missing or unowned records return 404. A stale revision or invalid state transition returns 409.

| Method and path | Access | Request |
| --- | --- | --- |
| GET /mine | Contributor | Lists their own posts and review status |
| POST /mine | Contributor | title, summary, content |
| PUT /mine/:id | Owner | title, summary, content |
| POST /mine/:id/submit | Owner | No body |
| GET /admin | Administrator | Lists posts, with pending items first |
| POST /admin/:id/review | Administrator | revision, decision (approve or reject), feedback required for rejection |
| POST /admin/:id/unpublish | Administrator | No body |
| DELETE /admin/:id | Administrator | No body |

## Database rollout

Fresh databases include this table through the existing loader. For an existing database, apply [004_blog_posts.sql](../migrations/004_blog_posts.sql) after the users table exists and before using the blog API. Verify the deployment on a disposable MySQL database first. Coordinate shared database changes with the team. The migration creates a table and does not change existing rows. If application code is rolled back, leave the table in place so submitted posts are preserved.
