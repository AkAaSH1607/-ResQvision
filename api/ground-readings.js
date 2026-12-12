
import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {

  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');

    return res.status(405).json({
      success: false,
      error: 'Method not allowed'
    });
  }

  if (
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return res.status(500).json({
      success: false,
      error: 'Server configuration missing'
    });
  }

  try {

    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { data, error } = await supabase
      .from('ground_sensor_readings')
      .select(`
        id,
        device_id,
        distance_cm,
        simulated_rainfall_percent,
        tilt_x,
        tilt_y,
        sos,
        risk_level,
        created_at
      `)
      .eq('device_id', 'GROUND-01')
      .order('created_at', { ascending: false })
      .limit(60);

    if (error) {

      console.error(error);

      return res.status(500).json({
        success: false,
        error: 'Unable to retrieve sensor readings'
      });
    }

    return res.status(200).json({
      success: true,
      count: data.length,
      readings: data
    });

  } catch (error) {

    console.error(error);

    return res.status(500).json({
      success: false,
      error: 'Server error'
    });
  }
}
