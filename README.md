# Rancho Project Search Platform

A modern, high-performance web application for searching and managing Rancho project information.

## 🌟 Features

### Public Search Interface
- Click the Rancho logo to switch between **light and dark modes**. The site starts in light mode and remembers a manual choice in this browser across Search and Admin.
- **Simple Search**: Quick lookup by 4-digit project number
- **Multi-Project Search**: Search multiple projects simultaneously (comma-separated)
- **Strata Plan Search**: Find projects by strata plan number
- **Advanced Search** supports multiple PM, FA, AP and AR names, project numbers, a Strata Plan, approximate project names and management status.
- **GST** appears on each Strata card whose project number is listed in `data/gst.csv`.
- **Real-time Statistics**: View total projects, NLM count, and search performance
- **Responsive Design**: Works seamlessly on desktop, tablet, and mobile devices

### Admin Dashboard
- **Admin login** uses this browser’s stored password.
- **Download Data** provides any of the seven published files or a ZIP of all seven. Confirm the current admin password for each download.
- **AP/AR Management**: Add, edit, and delete AP/AR distribution entries
- **CSV Upload**: Upload PM, NLM, and FA data files
- **Password Management**: Change admin password from the dashboard

## 🚀 Performance

- **Sub-5ms Search**: Optimized in-memory indexing for instant results
- **Refresh Data** checks the latest GitHub revision of `data/` on opening the site and on demand. Unchanged files are reused as a complete set.
- **Concurrent Users**: Supports multiple simultaneous searches
- **Lightweight**: No backend required, pure static deployment

## 📁 Repository Structure

```
rancho-search/
├── index.html          # Main search interface
├── project-search.js   # Strata indexing and matching
├── advanced-search.js  # People pickers, AND/OR controls and applied filters
├── data-source.js      # GitHub revision checks, data loading and fallback
├── admin.html          # Admin dashboard
├── theme.js            # Shared browser preference
├── theme.css           # Theme switch and dark palette
├── rancho-logo.png     # Company logo
├── README.md           # This file
└── data/
    ├── pm.csv          # Project Manager assignments
    ├── nlm.csv         # No Longer Managed projects list
    ├── fa.csv          # FA assignments
    ├── rm.csv          # RM files and units
    ├── gst.csv         # GST project numbers
    ├── ap.json         # AP distribution rules
    └── ar.json         # AR distribution rules
```

## 🛠️ Setup Instructions

### 1. Prepare Data Files

Ensure your CSV files are in the correct format:

**pm.csv** - Must include columns:
- `PROJ #` or `Proj#`: Project number
- `PROJECT NAME` supplies the name used in Advanced Search.
- `PM`: Project Manager name
- `STRATA PLAN` or `STRATA \nPLAN`: Strata plan number

**nlm.csv** - Must include column:
- `PROJ #` or `Proj#`: Project number

**fa.csv** - Must include columns:
- First column: Project number
- `FA`: FA name

**gst.csv** has one column headed `Project`. Enter one four-digit project number per row. A missing or invalid file triggers a warning on Strata results. Only update this list from a verified source.

### 2. Create JSON Files

For a new installation without existing assignments, initialize the two JSON files in `data/` as empty arrays. Keep existing AP and AR files when upgrading.

**data/ap.json**:
```json
[]
```

**data/ar.json**:
```json
[]
```

Dashboard edits remain in the current browser. Publish changes in the repository to update the search page.

### 3. Deploy to GitHub Pages

#### Method 1: Main Branch (Recommended)

1. Upload all files to your GitHub repository
2. Go to **Settings** → **Pages**
3. Under "Source", select **main** branch and **/ (root)** folder
4. Click **Save**
5. Wait 1-2 minutes for deployment

Your site will be available at: `https://yourusername.github.io/`

#### Method 2: gh-pages Branch

1. Create a new branch: `gh-pages`
2. Push your files to this branch
3. Go to **Settings** → **Pages**
4. Select **gh-pages** branch
5. Click **Save**

### 4. Configure Admin Access

1. Navigate to `https://yourusername.github.io/admin.html`
2. Login with default credentials:
   - Username: `Rancho`
   - Password: `apvan2024`
3. **Important**: Change the password immediately after first login!

### 5. Add AP/AR Distribution Rules

In the admin dashboard, add entries for AP and AR with:
- **Name**: Person's name
- **Portfolio**: Range (e.g., `5218-5337`) or open-ended (e.g., `5750+`)
- **Include**: Comma-separated specific project numbers to include
- **Exclude**: Comma-separated specific project numbers to exclude

Example:
```
Name: John Doe
Portfolio: 5200-5300
Include: 5150,5155
Exclude: 5250,5275
```

## 📊 Data Update Process

### Updating CSV Files

1. Edit CSV files locally
2. Commit changes: `git add data/ && git commit -m "Update project data"`
3. Push to GitHub: `git push origin main`
4. Open the search page or select **Refresh Data**. **Data Updated** shows the data commit time. **Website Published** in the footer shows the website deployment time.

Commit related edits together. The site checks the most recent commit that touched `data/` on `main` and reads all seven files from that commit. Changes to other paths do not invalidate the cached files. The current search is repeated when new data passes validation. Searches do not poll GitHub.

If GitHub is unavailable or the new files fail validation, the site displays a warning and keeps the last usable data. Without a saved copy it tries the published GitHub Pages files and labels them as unverified. Refresh again before relying on time-sensitive results.

Admin downloads check GitHub after password confirmation. ZIP files use a single data revision. If the version check fails, the dashboard offers the published Pages copy with a warning.

The repository is configured in `data-source.js`. Set `REPO` before deploying a fork.

### Updating AP/AR Rules

1. Go to admin dashboard
2. Make changes to AP/AR lists
3. Changes are saved automatically in browser localStorage
4. To share changes, update `data/ap.json` and `data/ar.json` in the repository. Download Data retrieves published files and excludes local drafts.

## 🎨 Features Breakdown

### Search Modes

1. **Simple Search**
   - Enter a single 4-digit project number
   - Instant results with all project details
   - A number found in `pm.csv` is active. Only numbers absent from that file get an NLM lookup. The NLM count excludes collisions and duplicates.

2. **Multi-Project**
   - Search multiple projects at once
   - Comma-separated input (e.g., `5164, 5200, 5300`)
   - Results displayed in cards

3. **Strata Plan**
   - Search by strata plan number
   - Case-insensitive partial matching
   - Returns all matching projects

### Advanced Search

Select **Advanced Search** beside **Admin Login**. The button turns green and the filters replace the regular search box. Select it again to return. Each view keeps its own input and results for the current page.

Enter one project number or a comma-separated list in **Project Numbers**. **Strata Plan** accepts a partial plan and ignores spaces and capitalization. Both fields are optional. Every project must meet all supplied project conditions, including the name and management status, regardless of the people settings.

1. Type a name, enter names separated by commas or select several names from a list. Choose **Done** to close the list. The arrow opens it without typing. You can also use the up and down keys, Enter to select a highlighted name and Escape to close the list.
2. When a role contains two or more names, choose **OR** (any, the default) or **AND** (all must share the project) beside that role. Each of PM, FA, AP and AR has its own setting.
3. Use **Match across roles** to require **AND** (all filled roles, the default) or **OR** (any filled role). Empty roles are ignored.

For example, select Anura and Edward under FA with **OR**, enter Jason Jin under AP and leave the cross-role setting on **AND**. The result includes Jason Jin’s projects with either FA. Adding `LMS2371` narrows that set to projects with a matching plan.

Select **Search Projects** to apply the filters. Remove a filter above the results to rerun the search without it. **Clear Results** dismisses the advanced results and keeps the form filled in. **Reset filters** clears both the advanced form and its results.

- Shared assignments appear under each person. AP and AR use the same assignments as the cards, including portfolio exceptions. Initials and full names follow the source files, with no inferred mappings. A complete code such as `CS` excludes `CCS`.
- Enter a partial project name, keywords in any order or an approximate spelling. For example, `confrence plaza` matches `CONFERENCE PLAZA (RESIDENTIAL)`. Exact names rank first.
- Choose **NLM Only** to list historical numbers or **Exclude NLM** to hide them. Only numbers from the PM list count toward the active total.
- Search by number, FA, AP or AR to find assignments missing from the PM list. The card shows the FA and uses the usual portfolio, include and exclude rules for AP and AR. Unavailable details display as `-`. A matching NLM record keeps its warning and badge.
- Active projects without an FA assignment show `-` in the FA field. Their PM information takes precedence over any NLM row with the same number.
- The **GST** label reflects list membership independently of management status. It can appear alongside NLM.

### Regression tests

Run `node --test tests/*.test.cjs` with Node.js 20 or later. The tests use synthetic records and require no dependencies.

### Result Display

Each result shows:
- Project Number
- Strata Plan (if available)
- AP Name
- AR Name
- FA Name
- PM Name
- NLM status (with warning if applicable)

## 🔒 Security Notes

- Admin password is stored in browser localStorage
- No server-side authentication required
- Change default password immediately
- AP/AR data is stored client-side
- Download confirmation helps prevent unintended exports on a logged-in device. The published CSV and JSON files remain public on GitHub Pages.

## 🌐 Browser Support

- Chrome/Edge: ✅ Full support
- Firefox: ✅ Full support
- Safari: ✅ Full support
- Mobile browsers: ✅ Full support

## 📱 Mobile Optimization

- Responsive grid layouts
- Touch-friendly buttons
- Optimized font sizes
- Smooth scrolling
- Collapsible sections

## ⚡ Performance Metrics

Typical performance on modern hardware:
- Initial data load: 500-1000ms (one-time)
- Simple search: <5ms
- Multi-project (10 items): <10ms
- Strata plan search: <50ms
- Index size: ~500+ projects

## 🛡️ Data Privacy

- All data processing happens client-side
- No tracking or analytics
- No cookies used
- No data sent to third parties

## 🔧 Troubleshooting

### Data not loading
- Check that CSV files are in the `data/` folder
- Verify that `pm.csv`, `nlm.csv`, `fa.csv`, `rm.csv`, `gst.csv`, `ap.json` and `ar.json` exist under `data/`.
- Check browser console for errors
- Select **Refresh Data**. If a warning appears, check the last data commit and retry when GitHub is available.

### Search returns no results
- Check for the number in `pm.csv`, `fa.csv` or `nlm.csv` and review any open filters.
- Check that project number is 4 digits
- Ensure CSV formatting is correct

### Admin login fails
- Default username: `Rancho`
- Default password: `apvan2024`
- Check for typos
- Clear browser cache if changed recently

## 📞 Support

For issues or questions, contact:
- **Developer**: Zeyong Jin
- **Repository**: [GitHub](https://github.com/zeyongj/zeyongj.github.io)

## 📄 License

© 2026 Zeyong Jin. All Rights Reserved.

Rancho logos and branding are proprietary assets of Rancho Management Services (B.C.) Ltd.

## 🎯 Future Enhancements

Potential features for future versions:
- Export search results to CSV
- Bookmark favorite projects
- Search history
- Dark mode toggle
- Project comparison view
- Email notifications for NLM changes

## 🙏 Acknowledgments

Built with:
- [PapaParse](https://www.papaparse.com/) - CSV parsing
- [fflate](https://github.com/101arrowz/fflate) builds ZIP downloads in the browser.
- Pure vanilla JavaScript - No frameworks
- GitHub Pages - Free hosting

---

**Version**: 2.0  
**Last Updated**: February 2026 
**Status**: Production Ready ✅
