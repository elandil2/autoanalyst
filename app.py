"""
AutoAnalyst - Flask Backend
Data analysis dashboard for CSV files with statistical analysis
Optimized for large datasets (millions of rows)
"""

from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import pandas as pd
import numpy as np
import os
from werkzeug.utils import secure_filename
import analytics

app = Flask(__name__, static_folder='static')
CORS(app)  # Enable CORS for local development

# Configuration
UPLOAD_FOLDER = 'uploads'
ALLOWED_EXTENSIONS = {'csv', 'xlsx', 'xls'}
MAX_CONTENT_LENGTH = 10 * 1024 * 1024 * 1024  # 10GB max file size

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = MAX_CONTENT_LENGTH

# Create upload folder if it doesn't exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# In-memory storage for uploaded data (for demo purposes)
# In production, use database or file-based storage
uploaded_data = {}


def allowed_file(filename):
    """Check if file extension is allowed"""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


@app.route('/')
def index():
    """Serve the main HTML page"""
    return send_from_directory('static', 'index.html')


def clean_for_json(obj):
    """
    Recursively clean data for JSON serialization:
    - Convert NaN/Infinity to None
    - Convert numpy types to native Python types
    """
    if isinstance(obj, float):
        if pd.isna(obj) or np.isinf(obj):
            return None
        return obj
    elif isinstance(obj, (np.integer, np.int64, np.int32)):
        return int(obj)
    elif isinstance(obj, (np.floating, np.float64, np.float32)):
        if pd.isna(obj) or np.isinf(obj):
            return None
        return float(obj)
    elif isinstance(obj, np.ndarray):
        return clean_for_json(obj.tolist())
    elif isinstance(obj, dict):
        return {k: clean_for_json(v) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [clean_for_json(i) for i in obj]
    elif pd.isna(obj):  # Handle pd.NA, pd.NaT
        return None
    return obj


@app.route('/api/upload', methods=['POST'])
def upload_file():
    """
    Handle CSV file upload
    Returns parsed data with column type detection
    Optimized for large files using chunked reading
    """
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    
    file = request.files['file']
    
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    
    if not allowed_file(file.filename):
        return jsonify({'error': 'Invalid file type. Only CSV, XLS, XLSX allowed'}), 400
    
    try:
        filename = secure_filename(file.filename)
        
        # Read CSV file
        # For very large files, you can use chunksize parameter
        if filename.endswith('.csv'):
            # Try different encodings
            try:
                df = pd.read_csv(file, encoding='utf-8')
            except UnicodeDecodeError:
                file.seek(0)
                df = pd.read_csv(file, encoding='latin-1')
        else:
            # Excel files
            df = pd.read_excel(file)
        
        # Limit to first 100k rows for initial preview (optional)
        # For full processing, remove this line
        # df = df.head(100000)
        
        # Detect column types
        column_types = analytics.detect_column_types(df)
        
        # Create column definitions
        columns = [
            {
                'key': col,
                'label': col.replace('_', ' '),
                'type': column_types[col]
            }
            for col in df.columns
        ]
        
        # Auto-detect date column
        date_column = analytics.guess_date_column(df)
        
        # Get numeric columns
        numeric_cols = [col for col, dtype in column_types.items() if dtype == 'number']
        
        # Store data in memory (use session ID in production)
        session_id = 'default'  # In production, generate unique session ID
        uploaded_data[session_id] = df
        
        # Prepare response data
        response_data = {
            'success': True,
            'fileName': filename,
            'rowCount': len(df),
            'columns': columns,
            'dateColumn': date_column,
            'numericColumns': numeric_cols,
            'sampleData': df.head(10).to_dict('records'),
            'sessionId': session_id
        }
        
        # Clean data for JSON serialization (handle NaN, Infinity)
        return jsonify(clean_for_json(response_data))
        
    except Exception as e:
        return jsonify({'error': f'Error processing file: {str(e)}'}), 500


@app.route('/api/analyze', methods=['POST'])
def analyze_data():
    """
    Perform statistical analysis on uploaded data
    Expects: sessionId, selectedColumns, dateColumn, dateRange
    Returns: aggregated data, trends, statistics, correlations
    """
    try:
        data = request.json
        session_id = data.get('sessionId', 'default')
        selected_columns = list(dict.fromkeys(data.get('selectedColumns', [])))
        kpi_columns = list(dict.fromkeys(data.get('kpiColumns', [])))
        date_column = data.get('dateColumn')
        date_range = data.get('dateRange', {})
        
        # Get uploaded dataframe
        if session_id not in uploaded_data:
            return jsonify({'error': 'No data found. Please upload a file first.'}), 404
        
        df = uploaded_data[session_id]
        
        # Validate columns exist
        for col in selected_columns + kpi_columns:
            if col not in df.columns:
                print(f"DEBUG: Column {col} not found in dataframe")
                return jsonify({'error': f'Column {col} not found in data'}), 400
        
        print(f"DEBUG: Analyzing with date_col={date_column}, range={date_range}")
        
        # 1. Aggregate by month if date column provided
        aggregated_data = []
        if date_column and date_column in df.columns:
            numeric_cols = [col for col in selected_columns + kpi_columns if col in df.columns]
            # Ensure we don't aggregate duplicate columns (pandas returns DataFrame slices for dupes)
            numeric_cols = list(dict.fromkeys(numeric_cols))
            aggregated_df = analytics.aggregate_by_month(df, date_column, numeric_cols)
            
            print(f"DEBUG: Aggregated df shape: {aggregated_df.shape}")
            
            # Filter by date range if provided
            if date_range.get('start') and date_range.get('end'):
                aggregated_df = aggregated_df[
                    (aggregated_df['monthLabel'] >= date_range['start']) &
                    (aggregated_df['monthLabel'] <= date_range['end'])
                ]
            
            # Replace NaN for JSON serialization
            aggregated_df_clean = aggregated_df.replace({pd.NA: None, pd.NaT: None})
            aggregated_df_clean = aggregated_df_clean.where(pd.notnull(aggregated_df_clean), None)
            aggregated_data = aggregated_df_clean.to_dict('records')
            
            print(f"DEBUG: Aggregated data records: {len(aggregated_data)}")
            
            # 2. Calculate trends for KPI columns
            trends = analytics.calculate_trends(aggregated_df, kpi_columns)
        else:
            print("DEBUG: No date column or date column not found")
            trends = []
        
        # 3. Perform full statistical analysis
        report = analytics.perform_full_analysis(df, selected_columns)
        
        response_data = {
            'success': True,
            'aggregatedData': aggregated_data,
            'trends': trends,
            'report': report
        }
        return jsonify(clean_for_json(response_data))
        
    except Exception as e:
        import traceback
        # Log full traceback for debugging
        with open('error.log', 'a', encoding='utf-8') as log_file:
            log_file.write("\n=== /api/analyze error ===\n")
            log_file.write(traceback.format_exc())
        traceback.print_exc()
        return jsonify({'error': f'Error analyzing data: {str(e)}'}), 500


@app.route('/api/missingness', methods=['POST'])
def calculate_missingness():
    """
    Calculate missingness statistics
    Optionally breakdown by category
    """
    try:
        data = request.json
        session_id = data.get('sessionId', 'default')
        metric_columns = data.get('metricColumns', [])
        category_column = data.get('categoryColumn')
        
        if session_id not in uploaded_data:
            return jsonify({'error': 'No data found'}), 404
        
        df = uploaded_data[session_id]
        
        result = analytics.calculate_missingness(df, metric_columns, category_column)
        
        return jsonify(clean_for_json({
            'success': True,
            'missingness': result
        }))
        
    except Exception as e:
        return jsonify({'error': f'Error calculating missingness: {str(e)}'}), 500


if __name__ == '__main__':
    print("=" * 60)
    print("AutoAnalyst - Data Analysis Dashboard")
    print("=" * 60)
    print("Server starting...")
    print("Open your browser to: http://localhost:5000")
    print("=" * 60)
    app.run(debug=True, host='0.0.0.0', port=5000)
