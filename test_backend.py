import pandas as pd
import requests
import io
import sys
import os

# Add current directory to path to import analytics
sys.path.append(os.getcwd())
from analytics import guess_date_column

def test_date_logic():
    print("Testing guess_date_column logic...")
    try:
        df = pd.read_csv('dfall_clean.csv')
        detected_col = guess_date_column(df)
        print(f"Detected date column: {detected_col}")
        
        if detected_col == 'created_date':
            print("SUCCESS: Correctly identified 'created_date'")
        else:
            print(f"FAILURE: Identified '{detected_col}' instead of 'created_date'")
            
    except Exception as e:
        print(f"Error testing logic: {e}")

def test_api_upload():
    print("\nTesting /api/upload endpoint...")
    url = 'http://localhost:5000/api/upload'
    files = {'file': open('dfall_clean.csv', 'rb')}
    
    try:
        response = requests.post(url, files=files)
        if response.status_code == 200:
            data = response.json()
            print("Upload successful")
            
            # Check date column in response
            metadata = data.get('metadata', {})
            date_col = metadata.get('dateColumn')
            print(f"API returned date column: {date_col}")
            
            if date_col in ['created_date', 'created_dt']:
                print(f"SUCCESS: API confirmed '{date_col}'")
            else:
                print(f"FAILURE: API returned '{date_col}'")
                return # Stop if date detection failed
            
            # Now test analysis endpoint
            print("\nTesting /api/analyze endpoint...")
            analyze_url = 'http://localhost:5000/api/analyze'
            analyze_payload = {
                'selectedColumns': metadata.get('numericColumns', [])[:3], # Select first 3 numeric cols
                'dateColumn': date_col,
                'kpiColumns': ['salary_min', 'salary_max']
            }
            
            analyze_response = requests.post(analyze_url, json=analyze_payload)
            if analyze_response.status_code == 200:
                analyze_data = analyze_response.json()
                agg_data = analyze_data.get('aggregatedData', [])
                print(f"Aggregated data points: {len(agg_data)}")
                
                if len(agg_data) > 0:
                    print("SUCCESS: Aggregation data present")
                else:
                    print("FAILURE: No aggregation data returned")
                    print(analyze_data)
            else:
                print(f"Analysis failed with status {analyze_response.status_code}")
                print(analyze_response.text)
                
        else:
            print(f"Upload failed with status {response.status_code}")
            print(response.text)
            
    except Exception as e:
        print(f"Error testing API: {e}")

if __name__ == "__main__":
    test_date_logic()
    test_api_upload()
