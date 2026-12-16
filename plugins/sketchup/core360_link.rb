# CORE360 Link for SketchUp (study version).
# Loader file: copy this file and the core360_link folder into SketchUp's
# Plugins folder, or zip both into core360_link.rbz and use
# Extensions > Extension Manager > Install Extension.
require 'sketchup.rb'
require 'extensions.rb'

module Senergy360
  module Core360Link
    VERSION = '0.1.0'.freeze
    unless file_loaded?(__FILE__)
      ex = SketchupExtension.new('CORE360 Link', 'core360_link/main')
      ex.description = 'Tag SketchUp groups and components with CORE360 product IDs and export a takeoff CSV for the CORE360 app.'
      ex.version = VERSION
      ex.creator = 'SENERGY360'
      ex.copyright = 'SENERGY360'
      Sketchup.register_extension(ex, true)
      file_loaded(__FILE__)
    end
  end
end
