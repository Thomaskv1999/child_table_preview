// Copyright (c) 2026, Thomas K V and contributors
// For license information, please see license.txt

(function () {
	const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|ico)($|\?)/i;
	const SAFE_URL_RE = /^(\/(?!\/)|https?:\/\/|data:image\/)/i;
	const HTML_TAG_RE = /<\/?(?:div|p|br|span|ul|ol|li|b|strong|i|em|u|h[1-6]|blockquote|pre|table|tr|td|th|a)\b[^>]*>/i;
	const IMAGE_KEY_CANDIDATES = ["image", "item_image", "thumbnail", "photo", "picture", "attach_image"];
	const NON_VALUE_FIELDTYPES = new Set([
		"Section Break",
		"Column Break",
		"Tab Break",
		"HTML",
		"Fold",
		"Heading",
		"Button",
		"Image",
	]);
	const IGNORED_KEYS = new Set([
		"doctype",
		"name",
		"owner",
		"creation",
		"modified",
		"modified_by",
		"parent",
		"parentfield",
		"parenttype",
		"idx",
		"docstatus",
		"__islocal",
		"__unsaved",
		"__original_name",
		"_user_tags",
		"_comments",
		"_assign",
		"_liked_by",
	]);

	let _preview_rules = null;
	let _meta_cache = {};
	let _is_loading = false;
	let _settings_callbacks = [];
	let removeTimer = null;
	let currentHoverRow = null;

	function cancelRemove() {
		clearTimeout(removeTimer);
	}

	function closePreview() {
		cancelRemove();
		currentHoverRow = null;

		const popup = document.querySelector(".child-hover-preview");
		if (popup) {
			popup.remove();
		}
	}

	function loadSettings(callback) {
		if (_preview_rules !== null) {
			if (callback) {
				callback(_preview_rules);
			}
			return;
		}

		if (callback) {
			_settings_callbacks.push(callback);
		}

		if (_is_loading) {
			return;
		}

		_is_loading = true;

		frappe.call({
			method: "child_table_preview.child_table_preview.doctype.child_table_preview_settings.child_table_preview_settings.get_preview_settings",
			callback(r) {
				_preview_rules = r.message || [];
				_is_loading = false;

				const callbacks = [..._settings_callbacks];
				_settings_callbacks = [];
				callbacks.forEach((cb) => cb(_preview_rules));
			},
			error() {
				_preview_rules = [];
				_is_loading = false;

				const callbacks = [..._settings_callbacks];
				_settings_callbacks = [];
				callbacks.forEach((cb) => cb(_preview_rules));
			},
		});
	}

	loadSettings();

	function clearCache() {
		_preview_rules = null;
		_meta_cache = {};
	}

	if (frappe.router && frappe.router.on) {
		frappe.router.on("change", clearCache);
	}

	$(document).on("page-change child_table_preview_settings_updated", clearCache);

	if (frappe.realtime) {
		frappe.realtime.on("child_table_preview_settings_updated", clearCache);
	}

	function isTouchDevice() {
		return (
			(window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
			(frappe.utils && typeof frappe.utils.is_xs === "function" && frappe.utils.is_xs())
		);
	}

	function getRowForm(rowElement) {
		const gridRow = rowElement ? $(rowElement).data("grid_row") : null;
		return gridRow?.frm || gridRow?.grid?.frm || null;
	}

	function isRowEditorOpen(rowElement) {
		const frm = getRowForm(rowElement);
		if (
			$(".grid-row-open").length > 0 ||
			$(".form-in-grid:visible").length > 0 ||
			$("#freeze:visible").length > 0 ||
			$(".modal.show:visible").length > 0 ||
			(frappe.ui?.form?.get_open_grid_form && frappe.ui.form.get_open_grid_form()) ||
			(frm && frm.cur_grid)
		) {
			return true;
		}

		if (rowElement) {
			const $row = $(rowElement);
			if (
				$row.hasClass("grid-row-open") ||
				$row.closest(".grid-row-open").length > 0 ||
				$row.closest(".form-in-grid").length > 0 ||
				$row.find(".form-in-grid:visible").length > 0 ||
				$row.closest(".form-grid").find(".grid-row-open").length > 0
			) {
				return true;
			}
		}

		return false;
	}

	function scheduleRemove() {
		cancelRemove();

		removeTimer = setTimeout(() => {
			const popup = document.querySelector(".child-hover-preview");
			if (!popup) return;

			const mouseInsidePopup = popup.matches(":hover");
			const mouseInsideRow = $(".grid-body .grid-row[data-name]:hover").length > 0;
			if (mouseInsidePopup || mouseInsideRow) {
				return;
			}

			closePreview();
		}, 100);
	}

	function filterPreviewFields(popup, value) {
		const query = (value || "").toLowerCase().trim();
		const queryNorm = query.replace(/[_\s-]+/g, " ");
		const fields = popup.querySelectorAll(".preview-field");
		let count = 0;

		fields.forEach((field) => {
			const isConfigured = field.getAttribute("data-configured") === "1";

			if (!query) {
				field.style.display = isConfigured ? "flex" : "none";
				if (isConfigured) {
					count++;
				}
				return;
			}

			const fieldName = (field.getAttribute("data-fieldname") || "").toLowerCase();
			const fieldNameNorm = fieldName.replace(/[_\s-]+/g, " ");
			const label = (field.getAttribute("data-label") || "").toLowerCase();
			const labelNorm = label.replace(/[_\s-]+/g, " ");
			const val = (field.getAttribute("data-value") || "").toLowerCase();
			const valNorm = val.replace(/[_\s-]+/g, " ");

			const matches =
				fieldName.includes(query) ||
				fieldNameNorm.includes(queryNorm) ||
				label.includes(query) ||
				labelNorm.includes(queryNorm) ||
				val.includes(query) ||
				valNorm.includes(queryNorm);

			field.style.display = matches ? "flex" : "none";
			if (matches) {
				count++;
			}
		});

		let message = popup.querySelector(".preview-no-results");
		if (count === 0) {
			if (!message) {
				message = document.createElement("div");
				message.className = "preview-no-results";
				popup.querySelector(".preview-fields").appendChild(message);
			}
			message.textContent = query
				? __("No matching fields found")
				: __("No configured preview fields to display");
		} else if (message) {
			message.remove();
		}
	}

	function extractImageUrl(val) {
		if (!val || typeof val !== "string") return "";
		let str = val.trim();
		const match = str.match(/<img[^>]+src=["']([^"']+)["']/i);
		if (match && match[1]) {
			str = match[1].trim();
		}
		if (str && !str.startsWith("http") && !str.startsWith("/") && !str.startsWith("data:")) {
			str = "/" + str;
		}
		return SAFE_URL_RE.test(str) ? str : "";
	}

	function isImageField(val, df) {
		if (!val) return false;

		if (typeof val === "string") {
			const str = val.trim();
			if (str.includes("<img") || str.startsWith("data:image/")) {
				return Boolean(extractImageUrl(str));
			}
			if (!df && IMAGE_EXT_RE.test(str)) {
				return Boolean(extractImageUrl(str));
			}
		}

		if (df) {
			if (df.fieldtype === "Attach Image" || df.fieldtype === "Image") {
				return Boolean(extractImageUrl(String(val)));
			}
			if (df.fieldtype === "Attach" && typeof val === "string" && IMAGE_EXT_RE.test(val.trim())) {
				return Boolean(extractImageUrl(val));
			}
		}

		return false;
	}

	function stripHtmlText(htmlStr) {
		let text = String(htmlStr || "");
		// Run up to 2 passes so both raw HTML and entity-escaped HTML (e.g. &lt;p&gt;) are stripped cleanly
		for (let i = 0; i < 2; i++) {
			const prepared = text
				.replace(/<br\s*\/?>/gi, "\n")
				.replace(/<\/(?:p|div|li|h[1-6]|tr|blockquote)>/gi, "\n");
			const temp = document.createElement("div");
			temp.innerHTML = prepared;
			text = (temp.textContent || temp.innerText || "")
				.replace(/\u00a0/g, " ")
				.replace(/\n{3,}/g, "\n\n")
				.trim();
			if (!HTML_TAG_RE.test(text) && !text.includes("ql-editor")) {
				break;
			}
		}
		return text;
	}

	function formatValue(val, df, doc, frm) {
		if (val === undefined || val === null || val === "") {
			return "";
		}

		if (isImageField(val, df)) {
			const rawUrl = extractImageUrl(String(val));
			if (!rawUrl) return "";
			const cleanUrl = frappe.utils.escape_html(rawUrl);
			return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="preview-thumbnail-wrap" title="${cleanUrl}"><img src="${cleanUrl}" class="preview-thumbnail" alt="Thumbnail" loading="lazy" /></a>`;
		}

		if (df && df.fieldtype === "Check") {
			return val ? __("Yes") : __("No");
		}

		if (df && df.fieldtype === "Currency" && frappe.format) {
			const currencySource =
				doc && df.options && !doc[df.options] && frm?.doc?.[df.options] ? frm.doc : doc || frm?.doc;
			const formatted = frappe.format(val, df, {}, currencySource);
			return stripHtmlText(formatted) || String(val);
		}

		if (
			(df && (df.fieldtype === "Text Editor" || df.fieldtype === "HTML Editor")) ||
			(typeof val === "string" && (val.includes("ql-editor") || HTML_TAG_RE.test(val)))
		) {
			return stripHtmlText(String(val));
		}

		if (df && (df.fieldtype === "Date" || df.fieldtype === "Datetime") && frappe.datetime) {
			return frappe.datetime.str_to_user(String(val));
		}

		return String(val);
	}

	function getChildDoctype(rowElement, rowName, frm) {
		const gridRow = $(rowElement).data("grid_row");
		if (gridRow?.doc?.doctype) {
			return gridRow.doc.doctype;
		}
		if (gridRow?.parent_df?.options) {
			return gridRow.parent_df.options;
		}

		const fieldname = $(rowElement).closest("[data-fieldname]").attr("data-fieldname");
		if (fieldname && frm && frm.fields_dict[fieldname]?.df?.options) {
			return frm.fields_dict[fieldname].df.options;
		}

		if (_preview_rules && rowName) {
			for (const rule of _preview_rules) {
				if (locals[rule.child_table]?.[rowName]) {
					return rule.child_table;
				}
			}
		}

		return null;
	}

	function findMatchingRule(childDoctype, parentDoctype) {
		const rules = _preview_rules || [];

		if (parentDoctype) {
			const exact = rules.find(
				(r) => r.child_table === childDoctype && r.parent_doctype === parentDoctype
			);
			if (exact) return exact;
		}

		return rules.find((r) => r.child_table === childDoctype && !r.parent_doctype) || null;
	}

	function positionPopup(popup, rowElement) {
		if (!popup || !rowElement) return;

		const rect = rowElement.getBoundingClientRect();
		const popupWidth = popup.offsetWidth || 320;
		const popupHeight = popup.offsetHeight || 300;
		const spaceRight = window.innerWidth - rect.right;
		const spaceLeft = rect.left;
		const spaceBelow = window.innerHeight - rect.bottom;
		const spaceAbove = rect.top;

		let left = 0;
		let top = 0;

		if (spaceRight >= popupWidth + 12) {
			left = rect.right + 8;
			top = rect.top;
		} else if (spaceLeft >= popupWidth + 12) {
			left = rect.left - popupWidth - 8;
			top = rect.top;
		} else {
			left = Math.max(10, Math.min(rect.left + 24, window.innerWidth - popupWidth - 10));
			if (spaceBelow >= popupHeight + 12) {
				top = rect.bottom + 8;
			} else if (spaceAbove >= popupHeight + 12) {
				top = rect.top - popupHeight - 8;
			} else {
				top = spaceBelow >= spaceAbove ? rect.bottom + 8 : rect.top - popupHeight - 8;
			}
		}

		left = Math.max(10, Math.min(left, window.innerWidth - popupWidth - 10));
		top = Math.max(10, Math.min(top, window.innerHeight - popupHeight - 10));

		popup.style.left = left + "px";
		popup.style.top = top + "px";
	}

	function shouldAutoFocusSearch(searchInput) {
		const active = document.activeElement;
		if (!active || active === document.body || active === searchInput) {
			return true;
		}
		// Avoid stealing focus while the user is typing inside a grid cell, inline editor, or dialog
		return !active.closest(".grid-row, .form-in-grid, .modal");
	}

	function showPreview(rowElement) {
		if (isTouchDevice() || isRowEditorOpen(rowElement)) {
			closePreview();
			return;
		}

		loadSettings(() => {
			if (isTouchDevice() || isRowEditorOpen(rowElement)) {
				closePreview();
				return;
			}
			// Guard against stale async callback after pointer has already left the row
			if (!document.body.contains(rowElement) || !rowElement.matches(":hover")) {
				return;
			}
			showPreviewWithSettings(rowElement);
		});
	}

	function showPreviewWithSettings(rowElement) {
		if (isTouchDevice() || !document.body.contains(rowElement)) {
			return;
		}

		if (isRowEditorOpen(rowElement)) {
			closePreview();
			return;
		}

		cancelRemove();
		currentHoverRow = rowElement;

		const rowName = $(rowElement).attr("data-name");
		if (!rowName) return;

		const gridRow = $(rowElement).data("grid_row");
		const frm = gridRow?.frm || gridRow?.grid?.frm || null;

		const childDoctype = getChildDoctype(rowElement, rowName, frm);
		if (!childDoctype) return;

		const item = (gridRow && gridRow.doc) || locals[childDoctype]?.[rowName];
		if (!item) return;

		const parentDoctype = frm?.doctype || item.parenttype || gridRow?.parent_df?.parent || "";
		const rule = findMatchingRule(childDoctype, parentDoctype);
		if (!rule || !rule.enabled) {
			closePreview();
			return;
		}

		const existing = document.querySelector(".child-hover-preview");
		if (existing && existing.dataset.rowName === rowName) {
			return;
		}
		if (existing) {
			existing.remove();
		}

		const cacheKey = `${parentDoctype}::${childDoctype}`;
		let availableDocfields = _meta_cache[cacheKey];
		if (!availableDocfields) {
			availableDocfields =
				(gridRow && Array.isArray(gridRow.docfields) && gridRow.docfields) ||
				(gridRow?.grid && Array.isArray(gridRow.grid.docfields) && gridRow.grid.docfields) ||
				(frappe.meta?.get_docfields && frappe.meta.get_docfields(childDoctype)) ||
				frappe.get_meta(childDoctype)?.fields ||
				[];
			_meta_cache[cacheKey] = availableDocfields;
		}

		const docfieldMap = {};
		availableDocfields.forEach((df) => {
			if (df && df.fieldname) {
				docfieldMap[df.fieldname] = df;
			}
		});

		function findDocfield(fname) {
			if (docfieldMap[fname]) return docfieldMap[fname];
			if (frappe.meta?.get_docfield) {
				return frappe.meta.get_docfield(childDoctype, fname) || null;
			}
			return null;
		}

		function getFieldLabel(fname, df) {
			return df && df.label ? __(df.label) : frappe.model.unscrub(fname);
		}

		function shouldSkipField(fname, df) {
			if (IGNORED_KEYS.has(fname) || fname.startsWith("__")) {
				return true;
			}
			if (df) {
				if (NON_VALUE_FIELDTYPES.has(df.fieldtype)) {
					return true;
				}
				if (
					df.permlevel &&
					frappe.perm &&
					typeof frappe.perm.has_perm === "function" &&
					!frappe.perm.has_perm(childDoctype, df.permlevel, "read", item)
				) {
					return true;
				}
			}
			return false;
		}

		const allFields = [];
		const seenFieldnames = new Set();

		function addField(fname, df, isConfigured) {
			if (!fname || seenFieldnames.has(fname) || shouldSkipField(fname, df)) {
				return;
			}
			const val = item[fname];
			const hasVal = val !== undefined && val !== null && val !== "";
			if (isConfigured && !hasVal) {
				return;
			}

			const isImage = hasVal ? isImageField(val, df) : false;
			const formattedVal = hasVal ? formatValue(val, df, item, frm) : "-";
			if (isConfigured && formattedVal === "") {
				return;
			}

			const displayVal = formattedVal || "-";
			allFields.push({
				fieldname: fname,
				label: getFieldLabel(fname, df),
				value: displayVal,
				raw_value: isImage ? String(val) : displayVal,
				is_image: isImage && Boolean(formattedVal),
				is_configured: isConfigured,
			});
			seenFieldnames.add(fname);
		}

		// Configured fields appear first; remaining docfields and row keys are searchable
		(rule.fields || []).forEach((fname) => addField(fname, findDocfield(fname), true));
		availableDocfields.forEach((df) => df && addField(df.fieldname, df, false));
		Object.keys(item).forEach((fname) => addField(fname, findDocfield(fname), false));

		if (!allFields.length) {
			return;
		}

		let primaryImageUrl = "";
		const imgField = allFields.find(
			(f) => f.is_image && f.raw_value && f.raw_value !== "-" && f.raw_value !== "null"
		);
		if (imgField) {
			primaryImageUrl = extractImageUrl(imgField.raw_value);
		}
		if (!primaryImageUrl) {
			for (const key of IMAGE_KEY_CANDIDATES) {
				const val = item[key];
				if (val && typeof val === "string" && isImageField(val, findDocfield(key))) {
					primaryImageUrl = extractImageUrl(val);
					if (primaryImageUrl) break;
				}
			}
		}
		if (!primaryImageUrl && item.item_code && window.locals?.Item?.[item.item_code]?.image) {
			const cachedImg = window.locals.Item[item.item_code].image;
			if (isImageField(cachedImg)) {
				primaryImageUrl = extractImageUrl(cachedImg);
			}
		}

		let avatarHtml = "";
		if (primaryImageUrl) {
			const cleanUrl = frappe.utils.escape_html(primaryImageUrl);
			avatarHtml = `
				<div class="preview-avatar-wrap">
					<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="preview-avatar-link" title="${frappe.utils.escape_html(
						__("Click to view full image")
					)}">
						<img src="${cleanUrl}" class="preview-avatar" alt="${frappe.utils.escape_html(__("Row Image"))}" loading="lazy" />
					</a>
				</div>
			`;
		}

		let html = `
			<div class="child-hover-preview" data-row-name="${frappe.utils.escape_html(rowName)}">
				${avatarHtml}
				<div class="preview-search">
					<input
						type="text"
						class="preview-search-input"
						placeholder="${frappe.utils.escape_html(__("Search all fields or values..."))}"
						autocomplete="off"
						spellcheck="false"
					/>
				</div>
				<div class="preview-fields">
		`;

		allFields.forEach((f) => {
			const displayStyle = f.is_configured ? "display: flex;" : "display: none;";
			const valueHtml = f.is_image ? f.value : frappe.utils.escape_html(String(f.value));

			html += `
				<div class="preview-field"
					data-fieldname="${frappe.utils.escape_html(String(f.fieldname))}"
					data-label="${frappe.utils.escape_html(String(f.label))}"
					data-value="${frappe.utils.escape_html(String(f.raw_value || f.value))}"
					data-configured="${f.is_configured ? "1" : "0"}"
					style="${displayStyle}">
					<span class="preview-field-label">${frappe.utils.escape_html(String(f.label))}</span>
					<strong class="preview-field-value">${valueHtml}</strong>
				</div>
			`;
		});

		html += `
				</div>
			</div>
		`;

		$("body").append(html);

		const popup = document.querySelector(".child-hover-preview");
		const searchInput = popup.querySelector(".preview-search-input");
		const avatarImg = popup.querySelector(".preview-avatar");
		if (avatarImg) {
			avatarImg.addEventListener("error", () => {
				avatarImg.closest(".preview-avatar-wrap")?.remove();
			});
		}

		popup.addEventListener("mousedown", (e) => e.stopPropagation());
		popup.addEventListener("pointerdown", (e) => e.stopPropagation());
		popup.addEventListener("click", (e) => e.stopPropagation());
		popup.addEventListener("mouseenter", cancelRemove);
		popup.addEventListener("mouseleave", scheduleRemove);

		searchInput.addEventListener("focus", cancelRemove);
		searchInput.addEventListener("keydown", (e) => {
			if (e.key === "Escape") {
				closePreview();
				return;
			}
			e.stopPropagation();
		});
		searchInput.addEventListener("keyup", function (e) {
			filterPreviewFields(popup, this.value);
			e.stopPropagation();
		});
		searchInput.addEventListener("input", function () {
			filterPreviewFields(popup, this.value);
			const fieldsContainer = popup.querySelector(".preview-fields");
			if (fieldsContainer) {
				fieldsContainer.scrollTop = 0;
			}
		});
		searchInput.addEventListener("change", function () {
			filterPreviewFields(popup, this.value);
		});

		positionPopup(popup, rowElement);

		if (shouldAutoFocusSearch(searchInput)) {
			try {
				searchInput.focus({ preventScroll: true });
			} catch (e) {
				// Ignore focus errors if element is detached
			}

			requestAnimationFrame(() => {
				if (!document.body.contains(searchInput)) return;
				if (isRowEditorOpen(rowElement)) {
					closePreview();
					return;
				}
				if (shouldAutoFocusSearch(searchInput)) {
					searchInput.focus({ preventScroll: true });
				}
			});
		}
	}

	$(document).off(".childPreview");

	$(document).on("mouseenter.childPreview", ".grid-body .grid-row[data-name]", function () {
		if (isTouchDevice() || isRowEditorOpen(this)) {
			closePreview();
			return;
		}
		showPreview(this);
	});

	$(document).on("mouseleave.childPreview", ".grid-body .grid-row[data-name]", function () {
		scheduleRemove();
	});

	$(document).on("mousedown.childPreview pointerdown.childPreview click.childPreview", function (e) {
		if (!$(e.target).closest(".child-hover-preview").length) {
			closePreview();
		}
	});

	$(document).on("click.childPreview", ".btn-open-row, .edit-grid-row", function () {
		closePreview();
	});

	$(document).on("form_render.childPreview", function () {
		closePreview();
	});

	if (window.MutationObserver) {
		const observer = new MutationObserver((mutations) => {
			if (!document.querySelector(".child-hover-preview")) {
				return;
			}

			for (const mutation of mutations) {
				if (mutation.type === "attributes" && mutation.attributeName === "class") {
					if (mutation.target.classList?.contains("grid-row-open")) {
						closePreview();
						return;
					}
				} else if (mutation.type === "childList") {
					for (const node of mutation.addedNodes) {
						if (
							node.nodeType === 1 &&
							(node.classList?.contains("grid-row-open") ||
								node.classList?.contains("form-in-grid") ||
								node.querySelector?.(".grid-row-open, .form-in-grid"))
						) {
							closePreview();
							return;
						}
					}
				}
			}
		});

		observer.observe(document.body, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ["class"],
		});
	}

	window.addEventListener(
		"scroll",
		function (e) {
			const popup = document.querySelector(".child-hover-preview");
			if (!popup || !currentHoverRow) return;

			if (e.target && (e.target === popup || popup.contains(e.target))) {
				return;
			}

			if (!document.body.contains(currentHoverRow)) {
				closePreview();
				return;
			}

			const rect = currentHoverRow.getBoundingClientRect();
			if (rect.bottom < 40 || rect.top > window.innerHeight - 40) {
				closePreview();
				return;
			}

			positionPopup(popup, currentHoverRow);
		},
		{ passive: true, capture: true }
	);

	// Scroll popup fields while room remains, then chain to page scroll
	document.addEventListener(
		"wheel",
		function (e) {
			const popup = document.querySelector(".child-hover-preview");
			if (!popup) return;

			const insidePopup = popup.contains(e.target);
			const row = e.target.closest?.(".grid-body .grid-row[data-name]");
			if (!insidePopup && !row) return;

			if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

			const fieldsContainer = popup.querySelector(".preview-fields");
			if (!fieldsContainer) return;

			const maxScroll = fieldsContainer.scrollHeight - fieldsContainer.clientHeight;
			if (maxScroll <= 1) return;

			const atBottom = fieldsContainer.scrollTop >= maxScroll - 1.5;
			const atTop = fieldsContainer.scrollTop <= 1.5;

			if (e.deltaY > 0 && !atBottom) {
				e.preventDefault();
				e.stopPropagation();
				fieldsContainer.scrollTop = Math.min(maxScroll, fieldsContainer.scrollTop + e.deltaY);
				cancelRemove();
			} else if (e.deltaY < 0 && !atTop) {
				e.preventDefault();
				e.stopPropagation();
				fieldsContainer.scrollTop = Math.max(0, fieldsContainer.scrollTop + e.deltaY);
				cancelRemove();
			}
		},
		{
			capture: true,
			passive: false,
		}
	);
})();
