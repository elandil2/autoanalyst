# AutoAnalyst - Python Edition

A powerful data analysis dashboard for CSV/Excel files with Python backend and vanilla JavaScript frontend. Built for logistics and enterprise applications handling millions of rows.

![AutoAnalyst Dashboard](https://img.shields.io/badge/Python-3.9+-blue.svg) ![Flask](https://img.shields.io/badge/Flask-3.0+-green.svg) ![License](https://img.shields.io/badge/license-MIT-blue.svg)

## Features

- 📊 **CSV/Excel Upload** - Handle files up to 10GB (configurable)
- 📈 **Statistical Analysis** - Mean, StdDev, Quantiles (p10-p99), Correlations
- 📉 **Interactive Charts** - Line, Bar, Area charts with Chart.js
- 🔥 **Correlation Heatmap** - Pearson correlation matrix visualization
- 📅 **Time Series Analysis** - Monthly aggregation with date range filtering
- 💳 **KPI Cards** - Key metrics with trend indicators (up/down/flat)
- 🔍 **Data Quality Analysis** - Missing data detection with category breakdown
- 🎨 **Modern Dark Theme** - Professional UI with glassmorphism effects

## Technology Stack

**Backend:**
- Flask (Python web framework)
- pandas (data manipulation)
- numpy (numerical operations)
- scipy (statistical calculations)

**Frontend:**
- Vanilla JavaScript (no frameworks)
- Chart.js (interactive charts)
- HTML5 Canvas (correlation heatmap)
- Modern CSS (dark theme, responsive)

## Installation

### Prerequisites
- Python 3.9 or higher
- pip (Python package manager)

### Setup

1. **Clone or navigate to the pythonic folder:**
```bash
cd pythonic
```

2. **Create a virtual environment (recommended):**
```bash
python -m venv venv

# Activate on Windows:
venv\Scripts\activate

# Activate on Mac/Linux:
source venv/bin/activate
```

3. **Install dependencies:**
```bash
pip install -r requirements.txt
```

## Running the Application

1. **Start the Flask server:**
```bash
python app.py
```

2. **Open your browser:**
Navigate to `http://localhost:5000`

3. **Upload your data:**
- Click or drag & drop CSV/Excel file
- Wait for processing (progress bar shows status)
- Dashboard loads automatically

## Usage Guide

### 1. File Upload
- Supported formats: CSV, XLSX, XLS
- Max file size: 10GB (configurable in `app.py`)
- Automatic column type detection
- Auto-detects date columns

### 2. Sidebar Controls

**Time Series:**
- Select date column from dropdown
- Use dual sliders to filter date range
- Chart updates automatically

**KPI Cards:**
- Check metrics to display as KPI cards
- Shows current value, trend, and % change

**Chart & Analysis:**
- Select metrics for time series chart
- Choose between Line, Bar, or Area chart types
- Metrics also used for correlation and statistics

### 3. Dashboard Components

**KPI Cards:**
- Displays key metrics at the top
- Green ↗ = increasing trend
- Red ↘ = decreasing trend
- Gray → = flat trend

**Temporal Trends Chart:**
- Interactive time series visualization
- Hover to see exact values
- Automatically aggregates by month

**Correlation Matrix:**
- Heatmap showing Pearson correlations
- Green = positive correlation
- Red = negative correlation
- Values range from -1.0 to 1.0

**Data Quality:**
- Shows missing data per column
- Optional category breakdown
- Visual progress bars

**Descriptive Statistics:**
- Comprehensive stats table (like pandas df.describe())
- Includes all quantiles: p25, p50 (median), p75, p90, p95, p99

## Configuration

### Increase Upload Limit

Edit `app.py` line 14:
```python
MAX_CONTENT_LENGTH = 10 * 1024 * 1024 * 1024  # 10GB
```

### Change Port

Edit `app.py` last line:
```python
app.run(debug=True, host='0.0.0.0', port=5000)  # Change port here
```

### Chunked Processing

For very large files (>1GB), uncomment line 67 in `app.py` to limit preview:
```python
df = df.head(100000)  # Load first 100k rows for preview
```

## Sample Data

A sample CSV file is included (`sample_data.csv`) with logistics data including:
- Date column
- Revenue, Costs, Profit metrics
- Category columns
- Some missing values for quality testing

## API Endpoints

- `POST /api/upload` - Upload and parse CSV/Excel file
- `POST /api/analyze` - Perform statistical analysis
- `POST /api/missingness` - Calculate missing data statistics

## Performance Tips

### For Million+ Row Datasets:

1. **Use CSV instead of Excel** (faster parsing)
2. **Filter data early** - Use date range to reduce dataset size
3. **Limit selected metrics** - Choose 5-10 columns max for analysis
4. **Consider sampling** - For initial exploration, load subset of data

### Memory Management:

- Close file when done to free memory
- Restart server periodically for very large batches
- In production, use database instead of in-memory storage

## Troubleshooting

**Upload fails:**
- Check file format (CSV, XLSX, XLS only)
- Verify file size < configured limit
- Check for encoding issues (UTF-8 recommended)

**Slow performance:**
- Reduce number of selected metrics
- Use date range filtering
- Consider data sampling

**Charts not showing:**
- Ensure date column is selected
- Check that metrics are selected
- Verify data has numeric values

## Development

Project structure:
```
pythonic/
├── app.py              # Flask backend
├── analytics.py        # Statistical analysis functions
├── static/
│   ├── index.html      # Main UI
│   ├── style.css       # Dark theme styles
│   └── app.js          # Frontend logic
├── uploads/            # Temporary file storage (auto-created)
├── requirements.txt    # Python dependencies
└── README.md          # This file
```

## License

MIT License - feel free to use for your logistics firm!

## Credits

Converted from TypeScript/React AutoAnalyst to Python/Flask for enterprise use cases with large datasets.
