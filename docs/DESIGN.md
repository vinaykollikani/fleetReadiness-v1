# Fleet Readiness Platform - Design System & UI/UX Guidelines

**Version**: 1.0  
**Status**: Reference  
**Last Updated**: July 2026  

---

## 1. DESIGN PRINCIPLES

### 1. Clarity Over Decoration
- Information-dense dashboards with clear hierarchy
- No unnecessary animations or visual clutter
- Use color and iconography deliberately

### 2. Efficiency
- Minimize clicks to complete workflows
- Keyboard shortcuts for power users
- Smart defaults (pre-filled forms)

### 3. Trust & Transparency
- Always show data source (asset, case, technician)
- Clear state transitions (no ambiguity)
- Error messages that explain what went wrong

### 4. Mobile-First (But Desktop-Optimized)
- Technician app: mobile optimized, simple
- Manager dashboard: desktop optimized, information-rich
- Responsive: works on phones, tablets, desktops

### 5. Accessibility
- WCAG 2.1 AA compliance
- Sufficient color contrast (>4.5:1)
- Keyboard navigation throughout
- Screen reader support

---

## 2. COLOR PALETTE

### Status Colors (Critical - Never Change)

| Status | Color | Hex | Usage |
|--------|-------|-----|-------|
| Ready / Green | Emerald | `#10b981` | Asset ready, work complete, success |
| Caution / Yellow | Amber | `#f59e0b` | Maintenance due, warning, attention needed |
| Down / Red | Red | `#ef4444` | Asset unavailable, critical, error |
| Neutral / Gray | Slate | `#64748b` | Inactive, background, neutral state |

### UI Color Palette

| Category | Color | Hex | Purpose |
|----------|-------|-----|---------|
| **Primary** | Blue | `#2563eb` | Buttons, links, primary actions |
| **Secondary** | Indigo | `#4f46e5` | Secondary actions, hover states |
| **Accent** | Purple | `#7c3aed` | Highlights, accents, premium features |
| **Success** | Green | `#10b981` | Success messages, confirmations |
| **Warning** | Amber | `#f59e0b` | Warnings, caution alerts |
| **Error** | Red | `#ef4444` | Errors, deletions, critical |
| **Info** | Cyan | `#06b6d4` | Information messages |
| **Background** | White | `#ffffff` | Page background |
| **Surface** | Gray-50 | `#f9fafb` | Card backgrounds, sections |
| **Border** | Gray-200 | `#e5e7eb` | Dividers, borders, subtle lines |
| **Text Primary** | Gray-900 | `#111827` | Main text, high contrast |
| **Text Secondary** | Gray-600 | `#4b5563` | Labels, descriptions, muted text |
| **Text Tertiary** | Gray-500 | `#6b7280` | Hints, smaller text |

### Dark Mode (Future)
- Background: `#1f2937`
- Surface: `#111827`
- Border: `#374151`
- Text Primary: `#f3f4f6`

---

## 3. TYPOGRAPHY

### Font Family
- **Headings & UI**: Inter (sans-serif)
- **Monospace**: JetBrains Mono (code, IDs, timestamps)

**Why Inter?**
- Modern, clean
- Excellent readability on screens
- Free (Google Fonts)
- Available in 9 weights (100-900)

### Font Sizes & Weights

| Role | Size | Weight | Line Height | Usage |
|------|------|--------|-------------|-------|
| **Display** | 36px | 700 | 1.2 | Page titles, main headings |
| **Heading 1** | 28px | 700 | 1.3 | Section titles, card headers |
| **Heading 2** | 24px | 600 | 1.3 | Subsection titles |
| **Heading 3** | 20px | 600 | 1.4 | Labels, emphasis |
| **Body Large** | 16px | 400 | 1.6 | Main content, descriptions |
| **Body Regular** | 14px | 400 | 1.5 | Normal text, paragraphs |
| **Body Small** | 12px | 400 | 1.4 | Labels, secondary text |
| **Caption** | 11px | 400 | 1.4 | Hints, metadata, timestamps |
| **Monospace** | 13px | 500 | 1.6 | IDs, timestamps, serial numbers |

### Text Examples

```html
<!-- Display -->
<h1 class="text-4xl font-bold">Fleet Readiness</h1>

<!-- Heading 1 -->
<h2 class="text-3xl font-bold">Maintenance Cases</h2>

<!-- Body -->
<p class="text-base text-gray-700">
  This asset requires attention. Repair estimated to take 2 hours.
</p>

<!-- Caption -->
<span class="text-xs text-gray-500">Last updated 5 minutes ago</span>
```

---

## 4. COMPONENT LIBRARY (Headless UI + Tailwind)

### Buttons

**Primary Button** (Main actions)
```html
<button class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition">
  Assign Work Order
</button>
```

**Secondary Button** (Alternative actions)
```html
<button class="border-2 border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-lg font-medium transition">
  Cancel
</button>
```

**Danger Button** (Delete/critical actions)
```html
<button class="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-medium transition">
  Delete Asset
</button>
```

**Sizes**:
- Small: `px-2 py-1 text-sm`
- Regular: `px-4 py-2 text-base`
- Large: `px-6 py-3 text-lg`

### Status Badges

```html
<!-- Ready (Green) -->
<span class="bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-medium">
  Ready
</span>

<!-- Caution (Yellow) -->
<span class="bg-yellow-100 text-yellow-800 px-3 py-1 rounded-full text-sm font-medium">
  Maintenance Due
</span>

<!-- Down (Red) -->
<span class="bg-red-100 text-red-800 px-3 py-1 rounded-full text-sm font-medium">
  Down
</span>
```

### Status Icons

| Status | Icon | Component |
|--------|------|-----------|
| Ready | ✓ (check) | `<CheckCircleIcon class="text-green-500" />` |
| Caution | ⚠ (warning) | `<ExclamationIcon class="text-yellow-500" />` |
| Down | ✕ (x) | `<XCircleIcon class="text-red-500" />` |

### Cards

```html
<div class="bg-white rounded-lg shadow border border-gray-200 p-6">
  <h3 class="text-lg font-bold text-gray-900 mb-2">Asset Details</h3>
  <p class="text-gray-600 mb-4">DRONE-001 • DJI Phantom 4</p>
  
  <div class="flex gap-4">
    <div>
      <span class="text-sm text-gray-500">Status</span>
      <span class="text-base font-medium text-green-600">Ready</span>
    </div>
    <div>
      <span class="text-sm text-gray-500">Location</span>
      <span class="text-base font-medium text-gray-900">Warehouse A</span>
    </div>
  </div>
</div>
```

### Forms

```html
<!-- Text Input -->
<div class="mb-4">
  <label class="block text-sm font-medium text-gray-700 mb-1">
    Asset Code
  </label>
  <input 
    type="text" 
    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
    placeholder="e.g., DRONE-001"
  />
  <p class="text-xs text-gray-500 mt-1">Unique identifier for this asset</p>
</div>

<!-- Select -->
<div class="mb-4">
  <label class="block text-sm font-medium text-gray-700 mb-1">
    Asset Type
  </label>
  <select class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
    <option>-- Select --</option>
    <option>Drone</option>
    <option>Vehicle</option>
    <option>Generator</option>
  </select>
</div>

<!-- Textarea -->
<div class="mb-4">
  <label class="block text-sm font-medium text-gray-700 mb-1">
    Description
  </label>
  <textarea 
    rows="4"
    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
    placeholder="Enter detailed description..."
  ></textarea>
</div>

<!-- Checkbox -->
<div class="flex items-center">
  <input type="checkbox" id="terms" class="w-4 h-4 text-blue-600 rounded" />
  <label for="terms" class="ml-2 text-sm text-gray-700">
    I agree to the terms and conditions
  </label>
</div>
```

### Tables

```html
<table class="w-full">
  <thead class="bg-gray-50 border-b border-gray-200">
    <tr>
      <th class="px-4 py-3 text-left text-xs font-semibold text-gray-900">Asset</th>
      <th class="px-4 py-3 text-left text-xs font-semibold text-gray-900">Status</th>
      <th class="px-4 py-3 text-left text-xs font-semibold text-gray-900">Location</th>
      <th class="px-4 py-3 text-right text-xs font-semibold text-gray-900">Actions</th>
    </tr>
  </thead>
  <tbody class="divide-y divide-gray-200">
    <tr class="hover:bg-gray-50 transition">
      <td class="px-4 py-3">
        <span class="font-medium text-gray-900">DRONE-001</span>
        <span class="block text-xs text-gray-500">DJI Phantom 4</span>
      </td>
      <td class="px-4 py-3">
        <span class="bg-green-100 text-green-800 px-2 py-1 rounded text-xs font-medium">Ready</span>
      </td>
      <td class="px-4 py-3 text-gray-600">Warehouse A</td>
      <td class="px-4 py-3 text-right">
        <button class="text-blue-600 hover:text-blue-900 text-sm">View</button>
      </td>
    </tr>
  </tbody>
</table>
```

### Modals

```html
<div class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
  <div class="bg-white rounded-lg shadow-lg max-w-md w-full mx-4">
    <!-- Header -->
    <div class="border-b border-gray-200 px-6 py-4">
      <h2 class="text-lg font-bold text-gray-900">Assign Work Order</h2>
    </div>
    
    <!-- Body -->
    <div class="px-6 py-4">
      <!-- Form content -->
    </div>
    
    <!-- Footer -->
    <div class="border-t border-gray-200 px-6 py-4 flex gap-2 justify-end">
      <button class="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">
        Cancel
      </button>
      <button class="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
        Assign
      </button>
    </div>
  </div>
</div>
```

---

## 5. LAYOUTS

### Dashboard Layout

```
┌─────────────────────────────────────────────┐
│         Header (Logo, User Menu)            │
├──────────┬──────────────────────────────────┤
│          │                                  │
│ Sidebar  │     Main Content Area            │
│ (Nav)    │                                  │
│          │  ┌───────────┬──────────────┐   │
│          │  │ Metric 1  │  Metric 2    │   │
│          │  ├───────────┼──────────────┤   │
│          │  │           │              │   │
│          │  │  Chart    │   Table      │   │
│          │  │           │              │   │
│          │  └───────────┴──────────────┘   │
│          │                                  │
└──────────┴──────────────────────────────────┘
```

### Form Layout

```
┌────────────────────────────────────┐
│    Form Title                      │
│    Form Description (optional)     │
├────────────────────────────────────┤
│  Field 1      Field 2              │
│  [Input]      [Input]              │
│                                    │
│  Field 3                           │
│  [Select]                          │
│                                    │
│  Field 4                           │
│  [Textarea]                        │
│                                    │
│            [Cancel] [Submit]       │
└────────────────────────────────────┘
```

### Mobile Layout

```
┌──────────────────────┐
│ ≡ Header            │ (Hamburger menu)
├──────────────────────┤
│                      │
│   Main Content       │
│   (Single Column)    │
│                      │
├──────────────────────┤
│ Bottom Nav Bar       │ (5 main sections)
└──────────────────────┘
```

---

## 6. RESPONSIVE BREAKPOINTS

Using Tailwind CSS breakpoints:

| Breakpoint | Screen Width | Usage |
|-----------|--------------|-------|
| `sm` | 640px | Small phones (landscape) |
| `md` | 768px | Tablets (portrait) |
| `lg` | 1024px | Tablets (landscape), small laptops |
| `xl` | 1280px | Desktops |
| `2xl` | 1536px | Large desktops |

**Example**:
```html
<!-- Full width on mobile, 2 columns on tablet, 3 columns on desktop -->
<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
  <div>Card 1</div>
  <div>Card 2</div>
  <div>Card 3</div>
</div>
```

---

## 7. ICONOGRAPHY

### Icon Library
Using Heroicons (18px, 24px, 32px sizes)

| Icon | Usage | Name |
|------|-------|------|
| ✓ | Approve, success, pass | `CheckIcon` |
| ✕ | Reject, error, fail | `XIcon` |
| ⚠ | Warning, attention | `ExclamationIcon` |
| ℹ | Information, help | `InformationCircleIcon` |
| 🔍 | Search | `MagnifyingGlassIcon` |
| ☰ | Menu | `Bars3Icon` |
| ↓ | Download, dropdown | `ArrowDownIcon` |
| ← | Back, previous | `ArrowLeftIcon` |
| ⚙ | Settings, config | `CogIcon` |
| 📝 | Document, edit | `DocumentIcon` |
| 📋 | List, form | `ClipboardIcon` |
| 🔔 | Notification | `BellIcon` |
| 👤 | User, profile | `UserIcon` |
| 👥 | Group, team | `UserGroupIcon` |
| 🚗 | Vehicle, asset | `TruckIcon` |
| 📍 | Location | `MapPinIcon` |
| 🕐 | Time, clock | `ClockIcon` |
| ⭐ | Rating, favorite | `StarIcon` |

---

## 8. SPACING SYSTEM

### Tailwind Spacing Scale

| Value | Pixels | Class | Usage |
|-------|--------|-------|-------|
| 0 | 0px | `p-0`, `m-0` | No space |
| 1 | 4px | `p-1`, `m-1` | Minimal padding |
| 2 | 8px | `p-2`, `m-2` | Small padding |
| 3 | 12px | `p-3`, `m-3` | Small-medium padding |
| 4 | 16px | `p-4`, `m-4` | Standard padding |
| 6 | 24px | `p-6`, `m-6` | Large padding |
| 8 | 32px | `p-8`, `m-8` | Extra large padding |

### Common Spacing Patterns

```html
<!-- Card with standard padding -->
<div class="bg-white rounded-lg p-6">Content</div>

<!-- Vertical stack with gap -->
<div class="space-y-4">
  <div>Item 1</div>
  <div>Item 2</div>
  <div>Item 3</div>
</div>

<!-- Horizontal stack with gap -->
<div class="flex gap-4">
  <div>Item 1</div>
  <div>Item 2</div>
</div>
```

---

## 9. SHADOWS & DEPTH

```css
/* Shadow Levels */
.shadow-sm { box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.shadow { box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1); }
.shadow-md { box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }
.shadow-lg { box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1); }
.shadow-xl { box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1); }

/* Usage */
<div class="shadow-md p-6">Card with medium shadow</div>
```

---

## 10. ANIMATIONS & TRANSITIONS

### Entrance Animations

```css
/* Fade In */
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* Slide In */
@keyframes slideInUp {
  from { transform: translateY(20px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}

/* Duration: 200ms for UI interactions, 300ms for modals */
```

### Hover States

```html
<!-- Button hover -->
<button class="bg-blue-600 hover:bg-blue-700 transition-colors duration-200">
  Click me
</button>

<!-- Card hover (lift effect) -->
<div class="shadow hover:shadow-lg hover:-translate-y-1 transition-all duration-200">
  Card content
</div>
```

### Loading States

```html
<!-- Skeleton loader (before content loads) -->
<div class="bg-gray-200 rounded animate-pulse h-12 w-full"></div>

<!-- Spinner (during async operation) -->
<div class="animate-spin">
  <svg class="w-6 h-6 text-blue-600">...</svg>
</div>
```

---

## 11. DATA VISUALIZATION (Charts)

### Chart Types & Guidelines

| Chart Type | Usage | Example |
|-----------|-------|---------|
| **Line** | Trends over time (MTTR, availability) | X-axis: date, Y-axis: metric value |
| **Bar** | Comparisons (assets by type, techs by workload) | X-axis: categories, Y-axis: count |
| **Pie** | Proportions (asset status breakdown) | Show >3 slices (group small slices) |
| **Table** | Precise values (maintenance history) | Sortable, filterable columns |

**Libraries**: Recharts (React), Chart.js (if needed)

```jsx
import { LineChart, Line, XAxis, YAxis } from 'recharts';

const data = [
  { date: 'Jan 1', mttr: 2.5 },
  { date: 'Jan 2', mttr: 2.2 },
  { date: 'Jan 3', mttr: 3.1 },
];

<LineChart width={800} height={400} data={data}>
  <XAxis dataKey="date" />
  <YAxis />
  <Line type="monotone" dataKey="mttr" stroke="#2563eb" />
</LineChart>
```

---

## 12. DARK MODE (Future Reference)

Though MVP uses light mode only, design is dark-mode ready:

```css
/* Tailwind dark mode classes */
<div class="bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
  Content that adapts to dark mode
</div>
```

Colors will automatically invert when user toggles dark mode (Phase 2).

---

## 13. ACCESSIBILITY GUIDELINES

### Color Contrast
- Text on background: >4.5:1 (WCAG AA)
- Large text (18px+): >3:1
- Icons: >3:1

### Keyboard Navigation
- All buttons, inputs, links reachable via Tab key
- Tab order follows visual flow (left-to-right, top-to-bottom)
- Enter/Space to activate buttons
- Arrow keys for dropdowns/menus

### Screen Readers
- Use semantic HTML (`<button>`, `<nav>`, `<main>`)
- Add `alt` text to all images
- Use `aria-label` for icon-only buttons
- Use `aria-describedby` for form hints

**Example**:
```html
<button aria-label="Assign work order" class="bg-blue-600 text-white">
  <CheckIcon />
</button>

<input 
  type="text" 
  aria-describedby="asset-code-hint"
  placeholder="e.g., DRONE-001"
/>
<span id="asset-code-hint">Unique identifier for this asset</span>
```

---

## 14. TAILWIND CSS CONFIGURATION

```javascript
// tailwind.config.js
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx}',
    './src/components/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        'status-ready': '#10b981',
        'status-caution': '#f59e0b',
        'status-down': '#ef4444',
        'brand-primary': '#2563eb',
        'brand-secondary': '#4f46e5',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      animation: {
        fadeIn: 'fadeIn 200ms ease-in-out',
        slideUp: 'slideUp 300ms ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),      // Better form styling
    require('@tailwindcss/typography'), // Rich text styling
  ],
};
```

---

## 15. DESIGN TOKENS REFERENCE

### Quick Copy-Paste Guide

**Status Colors**:
```
Ready:    #10b981 / bg-green-500
Caution:  #f59e0b / bg-yellow-500
Down:     #ef4444 / bg-red-500
Neutral:  #64748b / bg-slate-500
```

**Primary Actions**:
```
Background:  #2563eb (bg-blue-600)
Hover:       #1d4ed8 (bg-blue-700)
Active:      #1e40af (bg-blue-800)
Disabled:    #93c5fd (bg-blue-300)
```

**Text Colors**:
```
Primary:     #111827 (text-gray-900)
Secondary:   #4b5563 (text-gray-600)
Tertiary:    #6b7280 (text-gray-500)
Muted:       #9ca3af (text-gray-400)
```

---

**Document Owner**: Design Lead  
**Last Review**: July 2026  
**Next Review**: Quarterly (update components as added)
