# Privacy Policy

**Effective Date:** December 8, 2026

This Privacy Policy describes how **Child Table Preview** (`child_table_preview`) handles data when installed on a Frappe Framework or ERPNext site.

## 1. Data Collection and Storage

Child Table Preview **does not** collect, transmit, or store any personal data, usage analytics, or site data on external servers.

All configuration data—such as enabled status, target child tables, parent DocTypes, and selected preview fields—is stored exclusively inside your own Frappe site database under the `Child Table Preview Settings` and `Child Table Preview Rule` DocTypes.

## 2. Client-Side Processing

Hover preview popovers, search filtering, and image thumbnails operate entirely in the user's browser using data already loaded on the active Frappe Desk form (`grid_row.doc` / `locals`) and respect your site's existing field-level read permissions (`permlevel`).

## 3. Third-Party Sharing

Because the application performs no external network requests or telemetry reporting, no data is shared with the developer or any third party.

## 4. Changes to This Policy

Updates to this Privacy Policy will be published in this repository.

## 5. Contact

If you have questions about this Privacy Policy, contact:
- **Maintainer:** Thomas K V
- **Email:** thomaskv@faircodetech.com
- **Issues:** https://github.com/Thomaskv1999/child_table_preview/issues
