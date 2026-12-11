import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      error: 'Method not allowed'
    });
  }

  const apiKey = process.env.DEVICE_API_KEY;

  if (!apiKey ||
      !process.env.SUPABASE_URL ||
      !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return res.status(500).json({
      error: 'Server configuration missing'
    });
  }

  if (req.headers['x-api-key'] !== apiKey) {
    return res.status(401).json({
      error: 'Unauthorized device'
    });
  }

  try {
    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const body = typeof req.body === 'string'
      ? JSON.parse(req.body)
      : req.body;

    if (!body || typeof body !== 'object') {
      return res.status(400).json({
        error: 'Invalid request'
      });
    }

    const {
      device_id,
      distance_cm,
      simulated_rainfall_percent,
      tilt_x,
      tilt_y,
      sos,
      risk_level
    } = body;

    const validRisks = [
      'NORMAL',
      'WARNING',
      'DANGER',
      'SENSOR_FAULT'
    ];

    if (
      device_id !== 'GROUND-01' ||
      !Number.isFinite(distance_cm) ||
      distance_cm < -1 ||
      distance_cm > 500 ||
      !Number.isFinite(simulated_rainfall_percent) ||
      simulated_rainfall_percent < 0 ||
      simulated_rainfall_percent > 100 ||
      !Number.isFinite(tilt_x) ||
      !Number.isFinite(tilt_y) ||
      typeof sos !== 'boolean' ||
      !validRisks.includes(risk_level)
    ) {
      return res.status(400).json({
        error: 'Invalid sensor data'
      });
    }

    const { error } = await supabase
      .from('ground_sensor_readings')
      .insert({
        device_id,
        distance_cm,
        simulated_rainfall_percent,
        tilt_x,
        tilt_y,
        sos,
        risk_level
      });

    if (error) {
      console.error(error);
      return res.status(500).json({
        success: false,
        error: 'Database insert failed'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Sensor data received'
    });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      error: 'Request processing failed'
    });
  }
}