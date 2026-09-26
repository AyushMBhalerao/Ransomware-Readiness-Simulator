/**
 * Report Controller
 * Handles streaming downloads for Executive and Technical PDF audit reports.
 */

const reportService = require('../services/reportService');
const logger = require('../utils/logger');

class ReportController {
  /**
   * GET /api/reports/:assessmentId/executive
   * Generates and streams Executive Readiness Audit PDF Report
   */
  async getExecutiveReport(req, res, next) {
    try {
      const assessmentId = parseInt(req.params.assessmentId, 10);

      if (isNaN(assessmentId) || assessmentId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'A valid numeric Assessment ID is required.'
        });
      }

      const pdfBuffer = await reportService.generateExecutiveReport(assessmentId);

      if (!pdfBuffer) {
        return res.status(404).json({
          success: false,
          message: `Assessment #${assessmentId} not found or has no calculated scoring results yet.`
        });
      }

      logger.info(`Executive PDF Report generated for Assessment #${assessmentId} (${pdfBuffer.length} bytes)`);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="executive-report-assessment-${assessmentId}.pdf"`);
      res.setHeader('Content-Length', pdfBuffer.length);

      return res.status(200).send(pdfBuffer);
    } catch (error) {
      logger.error(`Error generating executive report: ${error.message}`);
      next(error);
    }
  }

  /**
   * GET /api/reports/:assessmentId/technical
   * Generates and streams Comprehensive Technical Audit PDF Report
   */
  async getTechnicalReport(req, res, next) {
    try {
      const assessmentId = parseInt(req.params.assessmentId, 10);

      if (isNaN(assessmentId) || assessmentId <= 0) {
        return res.status(400).json({
          success: false,
          message: 'A valid numeric Assessment ID is required.'
        });
      }

      const pdfBuffer = await reportService.generateTechnicalReport(assessmentId);

      if (!pdfBuffer) {
        return res.status(404).json({
          success: false,
          message: `Assessment #${assessmentId} not found or has no calculated scoring results yet.`
        });
      }

      logger.info(`Technical PDF Report generated for Assessment #${assessmentId} (${pdfBuffer.length} bytes)`);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="technical-report-assessment-${assessmentId}.pdf"`);
      res.setHeader('Content-Length', pdfBuffer.length);

      return res.status(200).send(pdfBuffer);
    } catch (error) {
      logger.error(`Error generating technical report: ${error.message}`);
      next(error);
    }
  }
}

module.exports = new ReportController();
