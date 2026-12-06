import axios from "axios";
import moment from "moment";
import config from "../configs/appConfig";
//Return promise that will return array of incidents order by date desc
export function getIncidents( startDate, endDate, state = null, lang = 'en', self_report_status=null, type="news", skip_cache = false, page_size=100000, signal = undefined) {
    const incidentsAPIUrl =
        config.api_endpoint +
        "/incidents?start=" +  moment(startDate).format("YYYY-MM-DD") +
        "&end=" + moment(endDate).format("YYYY-MM-DD") +
        (self_report_status? "&self_report_status=" + self_report_status:"") +
        "&type=" + type +
        "&lang=" + lang +
        (state ? "&state=" + state : "") +
        (skip_cache ? "&skip_cache=true" : "") +
        "&page_size=" + page_size;
    return axios.get(incidentsAPIUrl, signal ? { signal } : undefined).then((response) => {
        // The backend has returned both shapes over time:
        //   { incidents: [...], pagination: {...} }   (current)
        //   [...]                                     (older deployments)
        // Be tolerant of either so a backend rollback doesn't blank the list.
        const data = response && response.data;
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data.incidents)) return data.incidents;
        return [];
    });
}

export function getIncidentById(id, lang = 'en', signal = undefined) {
    const incidentAPIUrl =
        config.api_endpoint +
        "/incidents/" + encodeURIComponent(id) +
        "?lang=" + encodeURIComponent(lang || 'en');
    return axios.get(incidentAPIUrl, signal ? { signal } : undefined).then((response) => {
        return response && response.data;
    });
}

export function getStats( startDate, endDate, state = null, self_report_status=null, type="news", signal = undefined) {
    const statsAPIUrl =
        config.api_endpoint +
        "/stats?start=" +  moment(startDate).format("YYYY-MM-DD") +
        "&end=" + moment(endDate).format("YYYY-MM-DD") +
        (self_report_status? "&self_report_status=" + self_report_status:"") +
        "&type=" + type +
        (state ? "&state=" + state : "") +
        "&compact=true";
    return axios.get(statsAPIUrl, signal ? { signal } : undefined).then((response) => {
        return response.data;
    });
}
export function upsertIncident(incident) {
    const incidentAPIUrl = config.api_endpoint + "/incidents";
    const payload = { ...incident };
    if (!payload.incident_source) {
        payload.incident_source = "MANUAL";
    }
    return axios.post(incidentAPIUrl, payload)
        .then((response) => { return response.data && response.data.incident_id; });
}

// Update contact info for an existing self-reported incident.
// Mirrors the mobile services/incidents.service#updateIncidentContact call.
export function updateIncidentContact(id, contactData) {
    const incidentAPIUrl = config.api_endpoint + "/incidents/" + id + "/contact";
    return axios.post(incidentAPIUrl, contactData)
        .then((response) => { return response.data && response.data.incident_id; });
}

export function deleteIncident(id) {
    const incidentAPIUrl = config.api_endpoint + "/incidents/" + id;
    return axios.delete(incidentAPIUrl)
        .then((response) => { return response.data; });
}