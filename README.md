# Masna3ak (مصنعك) — AI-Powered On-Demand Manufacturing Marketplace

> **From Design to Product | من التصميم إلى المنتج الحقيقي**  
> An industrial-tech web application connecting engineers, startups, and makers with verified manufacturing workshops and factories across Egypt.

---

## 🌟 Key Features

### 1. Interactive 3D CAD WebGL Engine (Three.js)
- **Solid PBR Shading**: Inspect realistic materials (Carbon Fiber Nylon PA-CF, Billet Aluminum 6061-T6, Egyptian Cotton apparel).
- **Wireframe Topology**: Real-time triangular mesh inspection.
- **DFM Thickness & Stress Heatmap**: Visual gradient highlighting thin walls (< 0.8mm) and mechanical stress points.
- **Layer Slicer Plane**: Interactive slider slicing through CAD layers to preview toolpaths and print head trajectories.
- **3D Hotspot Pins**: Interactive pins on the 3D model linking directly to detected DFM issues.
- **CAD Camera Controls**: Top, Front, Isometric presets, 360° turntable auto-rotation, and bounding box dimensions.

### 2. Automated AI Design for Manufacturability (DFM)
- Fast geometric checks for watertightness (manifoldness), overhangs, degenerate faces, and volume calculations.
- Severity-graded inspection reports (Critical, Warning, Informational) with root causes and suggested corrections.
- Integrated **"Ask AI About My Design"** Copilot drawer for technical consulting.

### 3. Transparent EGP Cost Estimation Engine
- Transparent breakdown in Egyptian Pounds (EGP): raw material stock, machine runtime, setup fees, and volume discount curve.

### 4. Egyptian Manufacturer Marketplace
- Pre-seeded with verified workshops in Egyptian industrial hubs (10th of Ramadan, 6th of October, Borg El Arab, Alexandria, Shoubra El Kheima, Helwan).
- Dynamic compatibility match scores based on machine envelopes, materials, and batch quantities.

### 5. Quotation & Order Lifecycle
- Multi-quote comparison matrix.
- 8-stage manufacturing tracking stepper (Pending Confirmation → Awaiting Payment → Confirmed → In Production → Quality Check → Ready → Shipped → Delivered).
- Simulated Egyptian payment gateway (Paymob, Fawry, InstaPay).

### 6. Role Switcher for Hackathon Demonstrations
- Switch with 1-click in the header between **Customer Mode**, **Manufacturer Portal**, and **Admin Control Panel**.
- Full **English & Arabic (العربية)** bilingual support with native RTL layout.

---

## 🎨 Design System

Adheres strictly to the **Masna3ak Industrial Tech Design System**:
- **Canvas**: Off-White (`#FAF7F2`)
- **Cards**: Crisp White (`#FFFFFF`) with 1px border (`#E5E2DD`)
- **Primary Brand / CTAs**: Burgundy (`#7A0F2E`)
- **Secondary Structure**: Sand Beige (`#E8DCC6`)
- **Typography**: Manrope (Headings), Instrument Sans (Body), Cairo (Arabic), Fragment Mono / JetBrains Mono (Dimensions & EGP Pricing).

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+)
- npm

### Installation
```bash
# Clone the repository
git clone https://github.com/supermohamed55555-hash/hakthoon.git
cd hakthoon

# Install dependencies
npm install

# Run the development server
npm run dev
```

### Production Build
```bash
npm run build
npm run preview
```

---

## 📄 License
ISC License © 2026 Masna3ak Inc.
