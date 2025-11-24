"""
Statistical Analysis Module for AutoAnalyst
Optimized for large datasets with pandas/numpy/scipy
"""

import pandas as pd
import numpy as np
from scipy import stats
from typing import Dict, List, Tuple, Any, Optional


def format_compact_number(num: float) -> str:
    """Format numbers with K/M/B suffixes for readability"""
    if pd.isna(num):
        return "N/A"
    
    abs_num = abs(num)
    if abs_num >= 1_000_000_000:
        return f"{num/1_000_000_000:.1f}B"
    elif abs_num >= 1_000_000:
        return f"{num/1_000_000:.1f}M"
    elif abs_num >= 1_000:
        return f"{num/1_000:.1f}K"
    else:
        return f"{num:.1f}"


def detect_column_types(df: pd.DataFrame) -> Dict[str, str]:
    """
    Detect column types: numeric, string, or date
    Returns dict mapping column name to type
    """
    column_types = {}
    
    for col in df.columns:
        # Check if numeric
        if pd.api.types.is_numeric_dtype(df[col]):
            column_types[col] = 'number'
        # Check if datetime
        elif pd.api.types.is_datetime64_any_dtype(df[col]):
            column_types[col] = 'date'
        # Try parsing as date
        else:
            try:
                pd.to_datetime(df[col].dropna().head(100), errors='raise')
                column_types[col] = 'date'
            except:
                column_types[col] = 'string'
    
    return column_types


def guess_date_column(df: pd.DataFrame) -> Optional[str]:
    """
    Auto-detect the most likely date column
    Priority: datetime columns > date-named columns > parseable string columns
    """
    date_keywords = ['date', 'time', 'year', 'month', 'day', 'created', 'at', 'datetime', 'timestamp']
    exclude_keywords = ['latitude', 'longitude', 'lat', 'lon', 'id', 'amount', 'price', 'cost', 'salary']
    
    # First priority: actual datetime columns
    for col in df.columns:
        if pd.api.types.is_datetime64_any_dtype(df[col]):
            return col
    
    # Second priority: columns with date-like names that are parseable
    # STRICTLY exclude numeric columns to avoid selecting latitude/longitude
    for col in df.columns:
        # Skip if column is numeric
        if pd.api.types.is_numeric_dtype(df[col]):
            continue
            
        col_lower = col.lower()
        
        # Skip if column has exclusion keywords
        if any(keyword in col_lower for keyword in exclude_keywords):
            continue
            
        if any(keyword in col_lower for keyword in date_keywords):
            try:
                # Sample non-null values
                sample = df[col].dropna().head(100)
                if len(sample) > 0:
                    print(f"DEBUG: Testing column {col} for date...")
                    pd.to_datetime(sample, errors='raise')
                    print(f"DEBUG: Column {col} is a valid date column")
                    return col
            except Exception as e:
                print(f"DEBUG: Column {col} failed date parsing: {e}")
                continue
    
    print("DEBUG: No date column found in priority 2")
    
    # Third priority: any parseable column (but be very careful)
    for col in df.columns:
        # Skip if column is numeric
        if pd.api.types.is_numeric_dtype(df[col]):
            continue
            
        col_lower = col.lower()
        if any(keyword in col_lower for keyword in exclude_keywords):
            continue

        try:
            sample = df[col].dropna().head(100)
            if len(sample) > 0:
                pd.to_datetime(sample, errors='raise')
                return col
        except:
            continue
    
    return None


def aggregate_by_month(df: pd.DataFrame, date_col: str, numeric_cols: List[str]) -> pd.DataFrame:
    """
    Aggregate data by month, summing numeric columns
    Optimized for large datasets using pandas groupby
    """
    # Make a copy to avoid modifying original
    df_copy = df[[date_col] + numeric_cols].copy()
    
    # Convert date column to datetime
    df_copy[date_col] = pd.to_datetime(df_copy[date_col], errors='coerce')
    
    # Drop rows with invalid dates
    df_copy = df_copy.dropna(subset=[date_col])
    
    # Create month label (YYYY-MM format)
    df_copy['monthLabel'] = df_copy[date_col].dt.to_period('M').astype(str)
    
    # Group by month and sum numeric columns
    aggregated = df_copy.groupby('monthLabel')[numeric_cols].sum().reset_index()
    
    # Sort by month
    aggregated = aggregated.sort_values('monthLabel')
    
    return aggregated


def calculate_descriptive_stats(df: pd.DataFrame, numeric_cols: List[str]) -> List[Dict[str, Any]]:
    """
    Calculate comprehensive descriptive statistics for numeric columns
    Includes: count, mean, std, min, max, quantiles (p10, p25, p50, p75, p90, p95, p99)
    """
    stats_list = []
    
    for col in numeric_cols:
        # Get non-null values
        values = df[col].dropna()
        
        null_count = df[col].isna().sum()
        count = len(values)
        
        if count == 0:
            # Handle empty column
            stats_list.append({
                'column': col,
                'type': 'float64',
                'count': 0,
                'nullCount': int(null_count),
                'mean': 0,
                'min': 0,
                'max': 0,
                'stdDev': 0,
                'quantiles': {
                    'p10': 0, 'p25': 0, 'p50': 0, 'p75': 0,
                    'p90': 0, 'p95': 0, 'p99': 0
                }
            })
            continue
        
        # Calculate statistics
        quantiles = values.quantile([0.10, 0.25, 0.50, 0.75, 0.90, 0.95, 0.99])
        
        stats_list.append({
            'column': col,
            'type': str(df[col].dtype),
            'count': int(count),
            'nullCount': int(null_count),
            'mean': float(values.mean()),
            'min': float(values.min()),
            'max': float(values.max()),
            'stdDev': float(values.std()),
            'quantiles': {
                'p10': float(quantiles[0.10]),
                'p25': float(quantiles[0.25]),
                'p50': float(quantiles[0.50]),  # Median
                'p75': float(quantiles[0.75]),
                'p90': float(quantiles[0.90]),
                'p95': float(quantiles[0.95]),
                'p99': float(quantiles[0.99])
            }
        })
    
    return stats_list


def calculate_correlations(df: pd.DataFrame, numeric_cols: List[str]) -> List[Dict[str, Any]]:
    """
    Calculate Pearson correlation matrix for numeric columns
    Returns list of all pairwise correlations for heatmap rendering
    """
    correlations = []
    
    # Get correlation matrix using pandas (efficient for large datasets)
    corr_matrix = df[numeric_cols].corr(method='pearson')
    
    # Convert to list of dicts for JSON serialization
    for col_a in numeric_cols:
        for col_b in numeric_cols:
            correlation = corr_matrix.loc[col_a, col_b]
            correlations.append({
                'columnA': col_a,
                'columnB': col_b,
                'correlation': float(correlation) if not pd.isna(correlation) else 0.0
            })
    
    return correlations


def calculate_trends(aggregated_df: pd.DataFrame, metric_cols: List[str]) -> List[Dict[str, Any]]:
    """
    Calculate trends (up/down/flat) by comparing first and last values
    Returns percentage change and absolute change for KPI cards
    """
    if len(aggregated_df) < 2:
        return []
    
    trends = []
    first_row = aggregated_df.iloc[0]
    last_row = aggregated_df.iloc[-1]
    
    for col in metric_cols:
        if col not in aggregated_df.columns:
            continue
            
        start_val = first_row[col] if not pd.isna(first_row[col]) else 0
        end_val = last_row[col] if not pd.isna(last_row[col]) else 0
        
        absolute_change = end_val - start_val
        
        # Calculate percentage change
        if start_val != 0:
            percent_change = (absolute_change / abs(start_val)) * 100
        elif end_val != 0:
            percent_change = 100.0  # Infinite growth
        else:
            percent_change = 0.0
        
        # Determine trend direction
        if absolute_change > 0:
            trend = 'up'
        elif absolute_change < 0:
            trend = 'down'
        else:
            trend = 'flat'
        
        trends.append({
            'column': col,
            'trend': trend,
            'percentChange': float(percent_change),
            'absoluteChange': float(absolute_change),
            'currentValue': float(end_val)
        })
    
    return trends


def calculate_missingness(df: pd.DataFrame, metric_cols: List[str], category_col: Optional[str] = None) -> Dict[str, Any]:
    """
    Calculate missing data statistics
    If category_col provided, breakdown missingness by category
    """
    if category_col is None:
        # Global missingness
        result = {}
        for col in metric_cols:
            total = len(df)
            missing = df[col].isna().sum()
            result[col] = {
                'total': int(total),
                'missing': int(missing),
                'percentage': float(missing / total * 100) if total > 0 else 0
            }
        return result
    else:
        # Missingness by category
        result = {}
        categories = df[category_col].unique()
        
        for category in categories:
            if pd.isna(category):
                continue
                
            category_data = df[df[category_col] == category]
            category_result = {}
            
            for col in metric_cols:
                total = len(category_data)
                missing = category_data[col].isna().sum()
                category_result[col] = {
                    'total': int(total),
                    'missing': int(missing),
                    'percentage': float(missing / total * 100) if total > 0 else 0
                }
            
            result[str(category)] = category_result
        
        return result


def perform_full_analysis(df: pd.DataFrame, numeric_cols: List[str]) -> Dict[str, Any]:
    """
    Perform complete statistical analysis
    Returns comprehensive report with all statistics
    """
    return {
        'columnStats': calculate_descriptive_stats(df, numeric_cols),
        'correlations': calculate_correlations(df, numeric_cols),
        'totalRows': len(df)
    }
