import campaignJson from '../../content/campaign.json';
import { Campaign } from '../content/schemas';

/** The ten scenarios, for the world map and progress. Checked against the schema once, here. */
export const CAMPAIGN = Campaign.parse(campaignJson).scenarios;
